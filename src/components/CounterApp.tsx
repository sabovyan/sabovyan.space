import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";

type PhaseType = "timer" | "count" | "break";
type Mode = "idle" | "running" | "paused" | "done";
type CapabilityKind = "good" | "warn" | "bad";
type WorkoutMode = "timer" | "count";

type Workout = {
	day: string;
	focus: string;
	notes: string;
	items: readonly WorkoutItem[];
};

type WorkoutItem = {
	name: string;
	mode: WorkoutMode;
	rounds: number;
	breakSeconds: number;
	roundBreakSeconds?: number;
	detail: string;
	count?: number;
	seconds: number;
	unit?: string;
};

type Phase = {
	type: PhaseType;
	sourceMode: WorkoutMode | "break";
	name: string;
	detail: string;
	targetLabel: string;
	round: number;
	rounds: number;
	seconds: number;
	count?: number;
	nextBreakSeconds: number;
	nextBreakKind: "break" | "round" | "none";
};

type Settings = {
	defaultBreakSeconds: number;
	defaultRoundBreakSeconds: number;
};

type Capability = {
	kind: CapabilityKind;
	text: string;
};

type WakeLockSentinel = EventTarget & {
	release: () => Promise<void>;
};

type WakeLockNavigator = Navigator & {
	wakeLock?: {
		request: (type: "screen") => Promise<WakeLockSentinel>;
	};
	standalone?: boolean;
};

type WebkitWindow = Window & typeof globalThis & {
	webkitAudioContext?: typeof AudioContext;
};

const workouts: readonly Workout[] = [
	{
		day: "Monday",
		focus: "Strength A",
		notes: "Full body, hard day",
		items: [
			timerItem("Warm-up", 300, "Easy movement", 1, 0),
			countItem("Chair squat", 10, "reps", "Keep 2-3 reps in reserve.", 2, 45, 90),
			countItem("Incline push-up", 8, "reps", "Use a height where form stays clean.", 2, 45, 90),
			countItem("Dumbbell Romanian deadlift", 10, "reps", "Slow hinge, neutral back.", 2, 45, 90),
			countItem("One-arm dumbbell row", 10, "per side", "Pull with control.", 2, 0, 90),
			timerItem("Plank", 20, "Finisher", 1, 0),
		],
	},
	{
		day: "Tuesday",
		focus: "Mobility + walk",
		notes: "Easy recovery",
		items: [
			timerItem("Easy movement", 180, "Warm-up", 1, 0),
			countItem("Cat-cow", 8, "reps", "Slow and easy.", 1, 20),
			timerItem("Hip flexor stretch", 60, "30 seconds per side", 1, 15),
			timerItem("Hamstring stretch", 60, "30 seconds per side", 1, 15),
			countItem("Thoracic rotations", 8, "per side", "Move through comfortable range.", 1, 20),
			countItem("Shoulder wall slides", 10, "reps", "Keep ribs down.", 1, 20),
			timerItem("Optional walk", 1200, "Keep it conversational.", 1, 0),
		],
	},
	{
		day: "Wednesday",
		focus: "Strength B",
		notes: "Full body, controlled reps",
		items: [
			timerItem("Warm-up", 300, "Same warm-up", 1, 0),
			countItem("Dumbbell goblet squat", 10, "reps", "Slow controlled reps.", 2, 45, 90),
			countItem("Dumbbell floor press", 10, "reps", "Control the lowering.", 2, 45, 90),
			countItem("Glute bridge", 12, "reps", "Squeeze at the top.", 2, 45, 90),
			countItem("Dumbbell shoulder press", 8, "reps", "No leaning back.", 2, 0, 90),
			countItem("Dead bug", 8, "per side", "Slow control.", 1, 0),
		],
	},
	{
		day: "Thursday",
		focus: "Core + posture",
		notes: "Medium-light day",
		items: [
			timerItem("Easy movement", 240, "Warm-up", 1, 0),
			countItem("Bird dog", 8, "per side", "Steady hips.", 2, 30, 75),
			countItem("Dead bug", 8, "per side", "Slow control.", 2, 30, 75),
			timerItem("Side plank", 30, "15 seconds per side", 2, 30, 75),
			countItem("Glute bridge", 12, "reps", "Squeeze at the top.", 2, 30, 75),
			countItem("Dumbbell row", 10, "per side", "Posture focus.", 2, 0, 75),
			timerItem("Breathing stretch", 120, "Easy cooldown", 1, 0),
		],
	},
	{
		day: "Friday",
		focus: "Strength A repeat",
		notes: "Full body, hard but not max effort",
		items: [
			timerItem("Warm-up", 300, "Same warm-up", 1, 0),
			countItem("Chair squat", 10, "reps", "Add 1-2 reps only if form is good.", 2, 45, 90),
			countItem("Incline push-up", 8, "reps", "Stay clean, no maxing out.", 2, 45, 90),
			countItem("Dumbbell Romanian deadlift", 10, "reps", "Slow hinge, neutral back.", 2, 45, 90),
			countItem("One-arm dumbbell row", 10, "per side", "Pull with control.", 2, 0, 90),
			timerItem("Plank", 30, "Finisher", 1, 0),
		],
	},
	{
		day: "Saturday",
		focus: "Light cardio + mobility",
		notes: "Easy day",
		items: [
			timerItem("Easy movement", 300, "Warm-up", 1, 0),
			timerItem("Low-impact cardio", 1200, "Walk, step-ups, or marching.", 1, 30),
			timerItem("Hip stretch", 90, "Easy range", 1, 15),
			timerItem("Hamstring stretch", 90, "Easy range", 1, 15),
			timerItem("Chest stretch", 120, "Relax shoulders", 1, 0),
		],
	},
	{
		day: "Sunday",
		focus: "Recovery workout",
		notes: "Keep it easy",
		items: [
			timerItem("Very easy movement", 120, "Warm-up", 1, 15),
			countItem("Neck and shoulders", 6, "per side", "Gentle mobility", 1, 15),
			countItem("Hips and ankles", 8, "per side", "Gentle mobility", 1, 15),
			timerItem("Light walk", 300, "Optional", 1, 15),
			countItem("Breathing", 10, "breaths", "Optional", 1, 0),
		],
	},
];

const DEFAULT_SETTINGS: Settings = {
	defaultBreakSeconds: 45,
	defaultRoundBreakSeconds: 90,
};

const pillBaseClass =
	"inline-flex min-h-9 items-center gap-2 rounded-full border border-[#d9d5ca] bg-white/80 px-3 py-2 text-sm whitespace-nowrap text-[#62605a]";

const dotClasses: Record<CapabilityKind, string> = {
	good: "bg-[#0f766e]",
	warn: "bg-[#b85c00]",
	bad: "bg-[#b42318]",
};

function timerItem(
	name: string,
	seconds: number,
	detail: string,
	rounds: number,
	breakSeconds: number,
	roundBreakSeconds?: number,
): WorkoutItem {
	return {
		name,
		mode: "timer",
		seconds,
		rounds,
		breakSeconds,
		roundBreakSeconds,
		detail,
	};
}

function countItem(
	name: string,
	count: number,
	unit: string,
	detail: string,
	rounds: number,
	breakSeconds: number,
	roundBreakSeconds?: number,
): WorkoutItem {
	return {
		name,
		mode: "count",
		count,
		unit,
		seconds: 0,
		rounds,
		breakSeconds,
		roundBreakSeconds,
		detail,
	};
}

function buildPhases(workout: Workout, settings: Settings): Phase[] {
	const phases: Phase[] = [];

	workout.items.forEach((item, itemIndex) => {
		for (let round = 1; round <= item.rounds; round += 1) {
			const isFinalRound = round === item.rounds;
			const isFinalItem = itemIndex === workout.items.length - 1;
			const targetLabel =
				item.mode === "timer"
					? formatDuration(item.seconds)
					: `${item.count ?? 0} ${item.unit ?? "reps"}`;
			const roundBreakSeconds = item.roundBreakSeconds ?? settings.defaultRoundBreakSeconds;
			const nextBreakSeconds = !isFinalRound
				? roundBreakSeconds
				: (item.breakSeconds ?? (!isFinalItem ? settings.defaultBreakSeconds : 0));
			const nextBreakKind = !isFinalRound
				? "round"
				: nextBreakSeconds > 0
					? "break"
					: "none";

			phases.push({
				type: item.mode,
				sourceMode: item.mode,
				name: item.rounds > 1 ? `Round ${round}: ${item.name}` : item.name,
				detail: item.detail,
				targetLabel,
				round,
				rounds: item.rounds,
				seconds: item.seconds,
				count: item.count,
				nextBreakSeconds,
				nextBreakKind,
			});

			if (!isFinalRound && roundBreakSeconds > 0) {
				phases.push({
					type: "break",
					sourceMode: "break",
					name: "Round break",
					detail: `Next: ${item.name}, round ${round + 1} of ${item.rounds}.`,
					targetLabel: formatDuration(roundBreakSeconds),
					round,
					rounds: item.rounds,
					seconds: roundBreakSeconds,
					nextBreakSeconds: 0,
					nextBreakKind: "none",
				});
				continue;
			}

			const breakSeconds = item.breakSeconds ?? (!isFinalItem ? settings.defaultBreakSeconds : 0);

			if (breakSeconds > 0 && !isFinalItem) {
				const nextItem = workout.items[itemIndex + 1];
				phases.push({
					type: "break",
					sourceMode: "break",
					name: "Break",
					detail: `Next: ${nextItem.name}.`,
					targetLabel: formatDuration(breakSeconds),
					round,
					rounds: item.rounds,
					seconds: breakSeconds,
					nextBreakSeconds: 0,
					nextBreakKind: "none",
				});
			}
		}
	});

	return phases;
}

function formatTime(ms: number): string {
	const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatDuration(seconds: number): string {
	if (!seconds) return "0s";
	const minutes = Math.floor(seconds / 60);
	const rest = seconds % 60;
	if (minutes && rest) return `${minutes}m ${rest}s`;
	if (minutes) return `${minutes}m`;
	return `${rest}s`;
}

function getTodayWorkoutIndex(): number {
	return Math.max(0, (new Date().getDay() + 6) % 7);
}

function getCapabilities(wakeLockActive: boolean, mode: Mode): Capability[] {
	if (typeof window === "undefined") return [];

	const nav = navigator as WakeLockNavigator;
	const standalone = window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
	const canWake = Boolean(nav.wakeLock);
	const isSecure = window.isSecureContext;
	const notificationState = "Notification" in window ? Notification.permission : "unsupported";

	return [
		{
			kind: isSecure ? "good" : "bad",
			text: isSecure ? "HTTPS ready" : "HTTPS required for wake lock",
		},
		{
			kind: canWake ? "good" : "bad",
			text: canWake ? "Screen wake lock available" : "Screen wake lock unavailable",
		},
		{
			kind: standalone ? "good" : "warn",
			text: standalone ? "Installed app mode detected" : "Install to Home Screen for best iOS reliability",
		},
		{
			kind: notificationState === "granted" ? "good" : "warn",
			text: notificationState === "unsupported" ? "Notifications unsupported" : `Notifications ${notificationState}`,
		},
		{
			kind: wakeLockActive ? "good" : mode === "running" ? "warn" : canWake && isSecure ? "warn" : "bad",
			text: wakeLockActive
				? "Wake lock active"
				: mode === "running"
					? "Wake lock not active"
					: canWake && isSecure
						? "Wake lock ready"
						: "Wake lock unavailable",
		},
	];
}

export default function CounterApp() {
	const [dayIndex, setDayIndex] = createSignal(0);
	const [settings] = createSignal<Settings>(DEFAULT_SETTINGS);
	const [phaseIndex, setPhaseIndex] = createSignal(0);
	const [mode, setMode] = createSignal<Mode>("idle");
	const [deadlineMs, setDeadlineMs] = createSignal(0);
	const [remainingMs, setRemainingMs] = createSignal(0);
	const [totalMs, setTotalMs] = createSignal(0);
	const [wakeLockStatus, setWakeLockStatus] = createSignal<{
		text: string;
		kind: CapabilityKind;
	}>({ text: "Wake lock checking", kind: "warn" });
	const [wakeLockActive, setWakeLockActive] = createSignal(false);
	const [installedStatus, setInstalledStatus] = createSignal<{
		text: string;
		kind: CapabilityKind;
	}>({ text: "Browser mode", kind: "warn" });

	let wakeLock: WakeLockSentinel | null = null;
	let audioReady = false;
	let audioContext: AudioContext | null = null;
	let rafId = 0;

	const workout = createMemo(() => workouts[dayIndex()] ?? workouts[0]);
	const phases = createMemo(() => buildPhases(workout(), settings()));
	const phase = createMemo(() => phases()[phaseIndex()]);
	const capabilities = createMemo(() => getCapabilities(wakeLockActive(), mode()));
	const displayMs = createMemo(() => {
		const currentPhase = phase();
		if (!currentPhase || currentPhase.type === "count") return 0;
		return Math.max(0, remainingMs() || currentPhase.seconds * 1000);
	});
	const progress = createMemo(() => {
		const currentPhase = phase();
		if ((currentPhase?.type !== "timer" && currentPhase?.type !== "break") || !totalMs()) return 0;
		return Math.max(0, Math.min(360, 360 - (displayMs() / totalMs()) * 360));
	});
	const standalone = createMemo(() =>
		capabilities().some((capability) => capability.text === "Installed app mode detected"),
	);

	function syncDeviceStatus() {
		const nav = navigator as WakeLockNavigator;
		const canWake = Boolean(nav.wakeLock);
		const isSecure = window.isSecureContext;
		const isStandalone = window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;

		setInstalledStatus({
			text: isStandalone ? "Home Screen app" : "Browser mode",
			kind: isStandalone ? "good" : "warn",
		});

		if (!wakeLock && mode() !== "running") {
			setWakeLockStatus({
				text: canWake && isSecure ? "Wake lock ready" : "Wake lock unavailable",
				kind: canWake && isSecure ? "warn" : "bad",
			});
		}
	}

	async function requestNotificationPermission() {
		if (!("Notification" in window) || Notification.permission !== "default") return;
		try {
			await Notification.requestPermission();
		} catch {
			return;
		}
	}

	function cue(message: string) {
		if (audioReady && audioContext) {
			const now = audioContext.currentTime;
			[0, 0.16].forEach((offset) => {
				const oscillator = audioContext!.createOscillator();
				const gain = audioContext!.createGain();
				oscillator.frequency.value = 740;
				gain.gain.setValueAtTime(0.0001, now + offset);
				gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.02);
				gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.12);
				oscillator.connect(gain).connect(audioContext!.destination);
				oscillator.start(now + offset);
				oscillator.stop(now + offset + 0.14);
			});
		}

		if ("Notification" in window && Notification.permission === "granted") {
			new Notification("Counter", { body: message, tag: "counter-phase" });
		}
	}

	async function prepareAudio() {
		if (audioReady) return;
		const AudioContextConstructor = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
		if (!AudioContextConstructor) return;
		audioContext = new AudioContextConstructor();
		if (audioContext.state === "suspended") {
			await audioContext.resume();
		}
		audioReady = true;
	}

	async function requestWakeLock() {
		const nav = navigator as WakeLockNavigator;
		if (!nav.wakeLock || !window.isSecureContext) {
			setWakeLockStatus({ text: "Wake lock unavailable", kind: "bad" });
			setWakeLockActive(false);
			return;
		}

		try {
			if (wakeLock) return;
			wakeLock = await nav.wakeLock.request("screen");
			wakeLock.addEventListener("release", () => {
				wakeLock = null;
				setWakeLockActive(false);
				if (mode() === "running") {
					setWakeLockStatus({ text: "Wake lock released", kind: "warn" });
				}
			});
			setWakeLockActive(true);
			setWakeLockStatus({ text: "Wake lock active", kind: "good" });
		} catch {
			setWakeLockActive(false);
			setWakeLockStatus({ text: "Wake lock blocked", kind: "warn" });
		}
	}

	async function releaseWakeLock() {
		if (!wakeLock) return;
		await wakeLock.release();
		wakeLock = null;
		setWakeLockActive(false);
		setWakeLockStatus({ text: "Wake lock off", kind: "warn" });
	}

	async function startPhase(currentPhase = phase()) {
		if (!currentPhase || currentPhase.type === "count") return;

		const duration = remainingMs() || currentPhase.seconds * 1000;
		const nextDeadline = Date.now() + duration;
		setTotalMs(currentPhase.seconds * 1000);
		setDeadlineMs(nextDeadline);
		setRemainingMs(duration);
		setMode("running");
		syncDeviceStatus();

		void prepareAudio();
		void requestNotificationPermission();
		void requestWakeLock();
	}

	function pausePhase() {
		if (mode() !== "running") return;
		setRemainingMs(Math.max(0, deadlineMs() - Date.now()));
		setDeadlineMs(0);
		setMode("paused");
	}

	async function nextPhase() {
		const currentPhases = phases();
		const nextIndex = phaseIndex() + 1;
		if (nextIndex >= currentPhases.length) {
			setPhaseIndex(currentPhases.length);
			setMode("done");
			setDeadlineMs(0);
			setRemainingMs(0);
			setTotalMs(0);
			await releaseWakeLock();
			cue("Workout complete");
			return;
		}

		const nextPhaseItem = currentPhases[nextIndex];
		setPhaseIndex(nextIndex);
		setMode("idle");
		setRemainingMs(0);
		setTotalMs(0);
		setDeadlineMs(0);
		cue(nextPhaseItem.name);

		if (nextPhaseItem.type !== "count") {
			await startPhase(nextPhaseItem);
		}
	}

	async function resetWorkout() {
		setPhaseIndex(0);
		setMode("idle");
		setDeadlineMs(0);
		setRemainingMs(0);
		setTotalMs(0);
		await releaseWakeLock();
		syncDeviceStatus();
	}

	async function setWorkoutDay(nextDayIndex: number) {
		setDayIndex(nextDayIndex);
		await resetWorkout();
	}

	function phasePrimaryText(currentPhase: Phase | undefined): string {
		if (!currentPhase) return "00:00";
		if (currentPhase.type === "count") return String(currentPhase.count ?? 0);
		return formatTime(displayMs());
	}

	function phaseCaption(currentPhase: Phase | undefined): string {
		if (!currentPhase) return "Complete";
		if (currentPhase.type === "count") return currentPhase.targetLabel;
		if (mode() === "running") return currentPhase.type === "break" ? "Break running" : "Running";
		if (mode() === "paused") return "Paused";
		return `${phaseIndex() + 1} of ${phases().length}`;
	}

	function nextBreakLabel(currentPhase: Phase): string {
		if (currentPhase.type === "break") return "Current break";
		if (currentPhase.nextBreakKind === "round") {
			return `Round break ${formatDuration(currentPhase.nextBreakSeconds)}`;
		}
		if (currentPhase.nextBreakKind === "break") {
			return `Break ${formatDuration(currentPhase.nextBreakSeconds)}`;
		}
		return "No break";
	}

	function tick() {
		if (mode() === "running" && deadlineMs() > 0) {
			const nextRemaining = deadlineMs() - Date.now();
			setRemainingMs(Math.max(0, nextRemaining));
			if (nextRemaining <= 0) {
				void nextPhase();
			}
		}
		rafId = requestAnimationFrame(tick);
	}

	function cleanupDevelopmentServiceWorkers() {
		if (!import.meta.env.DEV || !("serviceWorker" in navigator)) return;

		navigator.serviceWorker
			.getRegistrations()
			.then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
			.catch(() => undefined);

		if ("caches" in window) {
			caches
				.keys()
				.then((keys) =>
					Promise.all(keys.filter((key) => key.startsWith("counter-")).map((key) => caches.delete(key))),
				)
				.catch(() => undefined);
		}
	}

	onMount(() => {
		setDayIndex(getTodayWorkoutIndex());
		syncDeviceStatus();
		cleanupDevelopmentServiceWorkers();
		tick();

		const onVisibilityChange = () => {
			if (document.visibilityState === "visible" && mode() === "running") {
				void requestWakeLock();
			}
		};
		document.addEventListener("visibilitychange", onVisibilityChange);

		if (import.meta.env.PROD && "serviceWorker" in navigator) {
			navigator.serviceWorker.register("/sw.js").catch(() => undefined);
		}

		onCleanup(() => {
			cancelAnimationFrame(rafId);
			document.removeEventListener("visibilitychange", onVisibilityChange);
			void releaseWakeLock();
		});
	});

	return (
		<main class="mx-auto w-full max-w-[1180px] px-3 py-5 sm:px-4">
			<header class="mb-5 grid gap-4 lg:flex lg:items-center lg:justify-between">
				<div class="grid gap-1">
					<a class="text-sm text-[#62605a] no-underline" href="/">
						sabovyan.space
					</a>
					<h1 class="m-0 text-[clamp(2rem,6vw,4.6rem)] leading-none font-black tracking-normal">
						Counter
					</h1>
				</div>
				<div class="flex flex-wrap gap-2" aria-live="polite">
					<div class={pillBaseClass}>
						<span class={`h-2 w-2 rounded-full ${dotClasses[wakeLockStatus().kind]}`} aria-hidden="true" />
						<span>{wakeLockStatus().text}</span>
					</div>
					<div class={pillBaseClass}>
						<span class={`h-2 w-2 rounded-full ${dotClasses[installedStatus().kind]}`} aria-hidden="true" />
						<span>{installedStatus().text}</span>
					</div>
				</div>
			</header>

			<section class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]" aria-label="Workout timer">
				<section
					class="rounded-lg border border-[#d9d5ca] bg-white/85 p-4 shadow-[0_16px_42px_rgb(31_28_23/0.12)] sm:p-5"
					aria-label="Workout session"
				>
					<div class="mb-4 grid gap-3 sm:flex sm:items-end sm:justify-between">
						<div>
							<p class="mb-2 text-xs font-bold tracking-[0.08em] text-[#62605a] uppercase">
								{workout().day} - {workout().notes}
							</p>
							<h2 class="m-0 text-2xl leading-tight font-black">{workout().focus}</h2>
						</div>
						<select
							class="min-h-11 w-full rounded-lg border border-[#d9d5ca] bg-white px-3 text-[#151515] sm:w-44"
							value={dayIndex()}
							aria-label="Workout day"
							onInput={(event) => void setWorkoutDay(Number(event.currentTarget.value))}
						>
							<For each={workouts}>
								{(workoutOption, index) => <option value={index()}>{workoutOption.day}</option>}
							</For>
						</select>
					</div>

					<ul class="grid gap-2">
						<For each={phases()}>
							{(planPhase, index) => {
								const isActive = createMemo(() => index() === phaseIndex());
								const isPast = createMemo(() => index() < phaseIndex());
								return (
									<li
										class={`rounded-lg border p-3 transition ${
											isActive()
												? "border-[#0f766e]/60 bg-[#0f766e]/10 shadow-[0_10px_28px_rgb(15_118_110/0.14)]"
												: isPast()
													? "border-[#d9d5ca] bg-[#f7f6f1]/70 text-[#62605a]"
													: "border-[#d9d5ca] bg-white/75"
										}`}
									>
										<div class="grid grid-cols-[30px_minmax(0,1fr)_auto] items-start gap-3 max-[560px]:grid-cols-[30px_minmax(0,1fr)]">
											<span
												class={`grid h-[30px] w-[30px] place-items-center rounded-full text-xs font-extrabold ${
													isActive()
														? "bg-[#0f766e] text-white"
														: isPast()
															? "bg-[#d9d5ca] text-[#62605a]"
															: "bg-[#ece8dc] text-[#62605a]"
												}`}
											>
												{index() + 1}
											</span>
											<div class="min-w-0">
												<div class="flex flex-wrap items-center gap-2">
													<span class="break-words font-extrabold">{planPhase.name}</span>
													<span
														class={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${
															planPhase.type === "break"
																? "bg-[#b85c00]/10 text-[#8a4300]"
																: planPhase.type === "timer"
																	? "bg-[#0f766e]/10 text-[#0f766e]"
																	: "bg-[#ece8dc] text-[#62605a]"
														}`}
													>
														{planPhase.type}
													</span>
													<Show when={planPhase.rounds > 1}>
														<span class="text-xs font-bold text-[#62605a]">
															Round {planPhase.round}/{planPhase.rounds}
														</span>
													</Show>
												</div>
												<p class="mt-1 text-sm leading-snug text-[#62605a]">{planPhase.detail}</p>
											</div>
											<div class="text-right text-sm font-bold whitespace-nowrap text-[#151515] tabular-nums max-[560px]:col-start-2 max-[560px]:text-left">
												{planPhase.targetLabel}
											</div>
										</div>

										<Show when={isActive()}>
											<div class="mt-4 grid gap-3 rounded-lg border border-[#0f766e]/20 bg-white/80 p-3">
												<div class="grid gap-3">
													<div>
														<div class="text-xs font-bold tracking-[0.08em] text-[#62605a] uppercase">
															Active
														</div>
														<div class="mt-1 text-4xl leading-none font-black tracking-normal tabular-nums">
															{phasePrimaryText(planPhase)}
														</div>
														<div class="mt-1 text-sm text-[#62605a]">{phaseCaption(planPhase)}</div>
													</div>
													<div class="grid gap-2 text-sm sm:grid-cols-3">
														<div class="rounded-lg border border-[#d9d5ca] bg-white px-3 py-2">
															<div class="text-xs font-bold text-[#62605a] uppercase">Round</div>
															<div class="font-extrabold">
																{planPhase.rounds > 1
																	? `${planPhase.round} / ${planPhase.rounds}`
																	: "1 / 1"}
															</div>
														</div>
														<div class="rounded-lg border border-[#d9d5ca] bg-white px-3 py-2">
															<div class="text-xs font-bold text-[#62605a] uppercase">Target</div>
															<div class="font-extrabold tabular-nums">{planPhase.targetLabel}</div>
														</div>
														<div class="rounded-lg border border-[#d9d5ca] bg-white px-3 py-2">
															<div class="text-xs font-bold text-[#62605a] uppercase">Next</div>
															<div class="font-extrabold">{nextBreakLabel(planPhase)}</div>
														</div>
													</div>
													<div class="grid grid-cols-4 gap-2">
														<button
															class="min-h-11 min-w-0 rounded-lg border border-[#0f766e] bg-[#0f766e] px-2 text-sm font-extrabold whitespace-nowrap text-white transition hover:bg-[#115e59] disabled:cursor-not-allowed disabled:opacity-45 sm:text-base"
															type="button"
															disabled={mode() === "running" || planPhase.type === "count"}
															onClick={() => void startPhase()}
														>
															{mode() === "paused" ? "Resume" : "Start"}
														</button>
														<button
															class="min-h-11 min-w-0 rounded-lg border border-[#d9d5ca] bg-[#f7f6f1] px-2 text-sm whitespace-nowrap text-[#151515] transition disabled:cursor-not-allowed disabled:opacity-45 sm:text-base"
															type="button"
															disabled={mode() !== "running"}
															onClick={pausePhase}
														>
															Pause
														</button>
														<button
															class="min-h-11 min-w-0 rounded-lg border border-[#d9d5ca] bg-[#f7f6f1] px-2 text-sm whitespace-nowrap text-[#151515] transition disabled:cursor-not-allowed disabled:opacity-45 sm:text-base"
															type="button"
															onClick={() => void nextPhase()}
														>
															{planPhase.type === "count" ? "Complete" : "Next"}
														</button>
														<button
															class="min-h-11 min-w-0 rounded-lg border border-red-200 bg-white px-2 text-sm whitespace-nowrap text-[#b42318] transition sm:text-base"
															type="button"
															onClick={() => void resetWorkout()}
														>
															Reset
														</button>
													</div>
												</div>
												<Show when={planPhase.type !== "count"}>
													<div class="h-2 overflow-hidden rounded-full bg-[#e2ded3]">
														<div
															class="h-full rounded-full bg-[#0f766e] transition-[width]"
															style={{ width: `${(progress() / 360) * 100}%` }}
														/>
													</div>
												</Show>
											</div>
										</Show>
									</li>
								);
							}}
						</For>
					</ul>
				</section>

				<aside class="grid gap-4">
					<section
						class="rounded-lg border border-[#d9d5ca] bg-white/85 p-4 shadow-[0_16px_42px_rgb(31_28_23/0.12)]"
						aria-label="Device capability"
					>
						<h2 class="m-0 text-base font-extrabold">Device</h2>
						<ul class="mt-3 grid gap-2">
							<For each={capabilities()}>
								{(capability) => (
									<li class="grid grid-cols-[8px_minmax(0,1fr)] items-start gap-2 text-sm leading-snug text-[#62605a]">
										<span
											class={`mt-1.5 h-2 w-2 rounded-full ${dotClasses[capability.kind]}`}
											aria-hidden="true"
										/>
										<span>{capability.text}</span>
									</li>
								)}
							</For>
						</ul>
						<Show when={!standalone()}>
							<p class="mt-3 text-sm leading-snug text-[#62605a]">
								iOS needs Home Screen app mode on iOS 18.4+ for screen wake lock.
							</p>
						</Show>
					</section>
				</aside>
			</section>
		</main>
	);
}
