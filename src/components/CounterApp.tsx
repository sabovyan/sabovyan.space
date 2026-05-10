import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from "solid-js";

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
	visual: WorkoutVisual;
	rounds: number;
	breakSeconds: number;
	roundBreakSeconds?: number;
	detail: string;
	count?: number;
	seconds: number;
	unit?: string;
};

type WorkoutVisualTone = "green" | "amber" | "blue" | "slate" | "rose";

type WorkoutVisual = {
	label: string;
	tone: WorkoutVisualTone;
	imageUrl?: string;
	imageAlt?: string;
};

type Phase = {
	type: PhaseType;
	sourceMode: WorkoutMode | "break";
	sourceItemIndex: number;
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
			timerItem("Very easy movement", 10, "Warm-up", 3, 10, 10),
			countItem("Neck and shoulders", 6, "per side", "Gentle mobility", 2, 15, 10),
			countItem("Hips and ankles", 8, "per side", "Gentle mobility", 1, 15),
			timerItem("Light walk", 300, "Optional", 1, 15),
			countItem("Breathing", 10, "breaths", "Optional", 1, 0),
		],
	},
];

const DEFAULT_SETTINGS: Settings = {
	defaultBreakSeconds: 10,
	defaultRoundBreakSeconds: 10,
};

type ButtonVariant = "primary" | "secondary" | "danger" | "icon" | "stepper";

const buttonBaseClass =
	"inline-flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border whitespace-nowrap transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[#0f766e]/35 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45";

const buttonVariantClasses: Record<ButtonVariant, string> = {
	primary: "border-[#0f766e] bg-[#0f766e] text-white hover:border-[#115e59] hover:bg-[#115e59] active:bg-[#134e4a]",
	secondary:
		"border-[#d9d5ca] bg-[#f7f6f1] text-[#151515] hover:border-[#c9c2b4] hover:bg-[#ece8dc] active:bg-[#e2ded3]",
	danger: "border-red-200 bg-white text-[#b42318] hover:border-red-300 hover:bg-red-50 active:bg-red-100",
	icon: "border-[#d9d5ca] bg-[#f7f6f1] text-[#151515] hover:border-[#c9c2b4] hover:bg-[#ece8dc] active:bg-[#e2ded3]",
	stepper:
		"border-[#d9d5ca] bg-[#f7f6f1] text-[#151515] hover:border-[#c9c2b4] hover:bg-[#ece8dc] active:bg-[#e2ded3]",
};

function buttonClass(variant: ButtonVariant, extra = ""): string {
	return `${buttonBaseClass} ${buttonVariantClasses[variant]} ${extra}`;
}

const dotClasses: Record<CapabilityKind, string> = {
	good: "bg-[#0f766e]",
	warn: "bg-[#b85c00]",
	bad: "bg-[#b42318]",
};

const visualToneClasses: Record<WorkoutVisualTone, string> = {
	green: "border-[#79b7ad] bg-[linear-gradient(135deg,#dff7ef,#8ecdc0)] text-[#0f766e]",
	amber: "border-[#d79a5a] bg-[linear-gradient(135deg,#fff0d8,#e1a15f)] text-[#8a4300]",
	blue: "border-[#8fb4d8] bg-[linear-gradient(135deg,#e7f0ff,#8fb4d8)] text-[#24517a]",
	slate: "border-[#aaa69d] bg-[linear-gradient(135deg,#f2f1ec,#aaa69d)] text-[#4f4b45]",
	rose: "border-[#e3a7a7] bg-[linear-gradient(135deg,#fff0f0,#e3a7a7)] text-[#8c2f2f]",
};

function workoutInitials(name: string): string {
	const words = name.split(/\s+/).filter(Boolean);
	const initials = words.slice(0, 2).map((word) => word[0]).join("");
	return initials.toUpperCase() || "WT";
}

function workoutVisual(name: string, mode: WorkoutMode, overrides: Partial<WorkoutVisual> = {}): WorkoutVisual {
	const lowerName = name.toLowerCase();
	const tone: WorkoutVisualTone =
		overrides.tone ??
		(lowerName.includes("walk") || lowerName.includes("movement")
			? "green"
			: lowerName.includes("shoulder") || lowerName.includes("neck")
				? "blue"
				: lowerName.includes("breath") || lowerName.includes("stretch")
					? "amber"
					: mode === "timer"
						? "green"
						: "slate");

	return {
		label: overrides.label ?? workoutInitials(name),
		tone,
		imageUrl: overrides.imageUrl,
		imageAlt: overrides.imageAlt,
	};
}

function timerItem(
	name: string,
	seconds: number,
	detail: string,
	rounds: number,
	breakSeconds: number,
	roundBreakSeconds?: number,
	visual?: Partial<WorkoutVisual>,
): WorkoutItem {
	return {
		name,
		mode: "timer",
		visual: workoutVisual(name, "timer", visual),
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
	visual?: Partial<WorkoutVisual>,
): WorkoutItem {
	return {
		name,
		mode: "count",
		visual: workoutVisual(name, "count", visual),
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
			const roundBreakSeconds = effectiveRoundBreakSeconds(item, settings);
			const nextBreakSeconds = !isFinalRound
				? roundBreakSeconds
				: !isFinalItem
					? effectiveItemBreakSeconds(item, settings)
					: 0;
			const nextBreakKind = !isFinalRound
				? "round"
				: nextBreakSeconds > 0
					? "break"
					: "none";

			phases.push({
				type: item.mode,
				sourceMode: item.mode,
				sourceItemIndex: itemIndex,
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
					sourceItemIndex: itemIndex,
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

			const breakSeconds = !isFinalItem ? effectiveItemBreakSeconds(item, settings) : 0;

			if (breakSeconds > 0 && !isFinalItem) {
				const nextItem = workout.items[itemIndex + 1];
				phases.push({
					type: "break",
					sourceMode: "break",
					sourceItemIndex: itemIndex,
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

function itemTargetLabel(item: WorkoutItem): string {
	return item.mode === "timer" ? formatDuration(item.seconds) : `${item.count ?? 0} ${item.unit ?? "reps"}`;
}

function effectiveRoundBreakSeconds(item: WorkoutItem, settings: Settings): number {
	if (item.rounds <= 1) return 0;
	const configuredBreak = item.roundBreakSeconds ?? settings.defaultRoundBreakSeconds;
	return configuredBreak > 0 ? settings.defaultRoundBreakSeconds : 0;
}

function effectiveItemBreakSeconds(item: WorkoutItem, settings: Settings): number {
	return item.breakSeconds > 0 ? settings.defaultBreakSeconds : 0;
}

function activePhaseTone(phase?: Phase): {
	marker: string;
	label: string;
	progress: string;
	row: string;
	panel: string;
} {
	if (phase?.type === "break") {
		return {
			marker: "bg-[#b85c00] text-white",
			label: "text-[#8a4300]",
			progress: "bg-[#b85c00]",
			row: "border-[#d79a5a] bg-[#fff7ed]/85",
			panel: "border-[#d79a5a] bg-[#fffaf2]",
		};
	}

	return {
		marker: "bg-[#0f766e] text-white",
		label: "text-[#0f766e]",
		progress: "bg-[#0f766e]",
		row: "border-[#79b7ad] bg-[#ecfdf8]/85",
		panel: "border-[#79b7ad] bg-[#f0fdfa]",
	};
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

type PhaseActionButtonsProps = {
	phase: Phase;
	mode: Mode;
	onToggle: () => void;
	onNext: () => void;
	onNextSlide: () => void;
	onReset: () => void;
};

type ControlIconName = "play" | "pause" | "step" | "slide" | "reset" | "settings" | "bell" | "close";

function ControlIcon(props: { name: ControlIconName }) {
	const paths: Record<ControlIconName, string[]> = {
		play: ["M8 5v14l11-7-11-7Z"],
		pause: ["M7 5h4v14H7z", "M13 5h4v14h-4z"],
		step: ["M6 5v14l8-7-8-7Z", "M16 5h2v14h-2Z"],
		slide: ["M4 5v14l8-7-8-7Z", "M12 5v14l8-7-8-7Z"],
		reset: ["M3 12a9 9 0 1 0 3-6.7", "M3 3v6h6"],
		settings: [
			"M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
			"M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 1 1 4.2 17l.1-.1A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1A2 2 0 1 1 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 1 1 19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z",
		],
		bell: [
			"M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z",
			"M13.7 21a2 2 0 0 1-3.4 0",
		],
		close: ["M6 6l12 12", "M18 6 6 18"],
	};

	return (
		<svg
			aria-hidden="true"
			class="h-4 w-4 shrink-0"
			fill={props.name === "play" || props.name === "pause" || props.name === "step" || props.name === "slide" ? "currentColor" : "none"}
			stroke={props.name === "play" || props.name === "pause" || props.name === "step" || props.name === "slide" ? "none" : "currentColor"}
			stroke-linecap="round"
			stroke-linejoin="round"
			stroke-width="2"
			viewBox="0 0 24 24"
		>
			<For each={paths[props.name]}>{(path) => <path d={path} />}</For>
		</svg>
	);
}

function PhaseActionButtons(props: PhaseActionButtonsProps) {
	const toggleLabel = () => {
		if (props.mode === "running") return "Pause";
		if (props.mode === "paused") return "Resume";
		return "Start";
	};
	const toggleIcon = () => (props.mode === "running" ? "pause" : "play");

	return (
		<div class="grid grid-cols-4 gap-2">
			<button
				class={buttonClass("primary", "min-h-11 px-2 text-[clamp(0.72rem,2.5vw,1rem)] font-extrabold")}
				type="button"
				disabled={props.phase.type === "count" && props.mode !== "running"}
				onClick={props.onToggle}
			>
				<ControlIcon name={toggleIcon()} />
				<span>{toggleLabel()}</span>
			</button>
			<button
				class={buttonClass("secondary", "min-h-11 px-2 text-[clamp(0.72rem,2.5vw,1rem)]")}
				type="button"
				onClick={props.onNext}
			>
				<ControlIcon name="step" />
				<span>Next Step</span>
			</button>
			<button
				class={buttonClass("secondary", "min-h-11 px-2 text-[clamp(0.72rem,2.5vw,1rem)]")}
				type="button"
				onClick={props.onNextSlide}
			>
				<ControlIcon name="slide" />
				<span>Next Slide</span>
			</button>
			<button
				class={buttonClass("danger", "min-h-11 px-2 text-[clamp(0.72rem,2.5vw,1rem)]")}
				type="button"
				onClick={props.onReset}
			>
				<ControlIcon name="reset" />
				<span>Reset</span>
			</button>
		</div>
	);
}

type SettingsModalProps = {
	settings: Settings;
	onChange: (settings: Settings) => void;
	onClose: () => void;
};

function SettingsModal(props: SettingsModalProps) {
	const clampSeconds = (value: number) => Math.max(0, Math.min(600, Number.isFinite(value) ? value : 0));
	const updateSetting = (key: keyof Settings, value: number) => {
		props.onChange({
			...props.settings,
			[key]: clampSeconds(value),
		});
	};
	const stepSetting = (key: keyof Settings, delta: number) => {
		updateSetting(key, props.settings[key] + delta);
	};

	return (
		<div class="fixed inset-0 z-50 grid place-items-end bg-black/35 p-3 sm:place-items-center" role="presentation">
			<section
				aria-label="Timer settings"
				aria-modal="true"
				class="w-full max-w-md rounded-2xl border border-[#d9d5ca] bg-white p-4 shadow-[0_24px_70px_rgb(31_28_23/0.22)]"
				role="dialog"
			>
				<div class="mb-4 flex items-center justify-between gap-3">
					<h2 class="m-0 text-xl font-black">Settings</h2>
					<button
						aria-label="Close settings"
						class={buttonClass("icon", "h-10 w-10 p-0")}
						type="button"
						onClick={props.onClose}
					>
						<ControlIcon name="close" />
					</button>
				</div>

				<div class="grid gap-3">
					<div class="grid gap-2">
						<label class="text-sm font-extrabold text-[#62605a]" for="break-seconds">
							Break (seconds)
						</label>
						<div class="grid grid-cols-[44px_minmax(0,1fr)_44px] gap-2">
							<button
								class={buttonClass("stepper", "min-h-11 px-0 text-xl font-black")}
								type="button"
								onClick={() => stepSetting("defaultBreakSeconds", -5)}
							>
								-
							</button>
							<input
								id="break-seconds"
								class="min-h-11 rounded-lg border border-[#d9d5ca] bg-white px-3 text-center text-lg font-black tabular-nums"
								inputmode="numeric"
								min="0"
								max="600"
								step="5"
								type="number"
								value={props.settings.defaultBreakSeconds}
								onInput={(event) => updateSetting("defaultBreakSeconds", Number(event.currentTarget.value))}
							/>
							<span class="sr-only">seconds</span>
							<button
								class={buttonClass("stepper", "min-h-11 px-0 text-xl font-black")}
								type="button"
								onClick={() => stepSetting("defaultBreakSeconds", 5)}
							>
								+
							</button>
						</div>
					</div>

					<div class="grid gap-2">
						<label class="text-sm font-extrabold text-[#62605a]" for="round-break-seconds">
							Round Break (seconds)
						</label>
						<div class="grid grid-cols-[44px_minmax(0,1fr)_44px] gap-2">
							<button
								class={buttonClass("stepper", "min-h-11 px-0 text-xl font-black")}
								type="button"
								onClick={() => stepSetting("defaultRoundBreakSeconds", -5)}
							>
								-
							</button>
							<input
								id="round-break-seconds"
								class="min-h-11 rounded-lg border border-[#d9d5ca] bg-white px-3 text-center text-lg font-black tabular-nums"
								inputmode="numeric"
								min="0"
								max="600"
								step="5"
								type="number"
								value={props.settings.defaultRoundBreakSeconds}
								onInput={(event) => updateSetting("defaultRoundBreakSeconds", Number(event.currentTarget.value))}
							/>
							<span class="sr-only">seconds</span>
							<button
								class={buttonClass("stepper", "min-h-11 px-0 text-xl font-black")}
								type="button"
								onClick={() => stepSetting("defaultRoundBreakSeconds", 5)}
							>
								+
							</button>
						</div>
					</div>
				</div>
			</section>
		</div>
	);
}

type DeviceModalProps = {
	capabilities: Capability[];
	standalone: boolean;
	onClose: () => void;
};

function DeviceModal(props: DeviceModalProps) {
	return (
		<div class="fixed inset-0 z-50 grid place-items-end bg-black/35 p-3 sm:place-items-center" role="presentation">
			<section
				aria-label="Device information"
				aria-modal="true"
				class="w-full max-w-md rounded-2xl border border-[#d9d5ca] bg-white p-4 shadow-[0_24px_70px_rgb(31_28_23/0.22)]"
				role="dialog"
			>
				<div class="mb-4 flex items-center justify-between gap-3">
					<h2 class="m-0 text-xl font-black">Device</h2>
					<button
						aria-label="Close device information"
						class={buttonClass("icon", "h-10 w-10 p-0")}
						type="button"
						onClick={props.onClose}
					>
						<ControlIcon name="close" />
					</button>
				</div>
				<ul class="grid gap-3">
					<For each={props.capabilities}>
						{(capability) => (
							<li class="grid grid-cols-[10px_minmax(0,1fr)] items-start gap-3 text-base leading-snug text-[#62605a]">
								<span
									class={`mt-2 h-2.5 w-2.5 rounded-full ${dotClasses[capability.kind]}`}
									aria-hidden="true"
								/>
								<span>{capability.text}</span>
							</li>
						)}
					</For>
				</ul>
				<Show when={!props.standalone}>
					<p class="mt-4 text-sm leading-snug text-[#62605a]">
						iOS needs Home Screen app mode on iOS 18.4+ for screen wake lock.
					</p>
				</Show>
			</section>
		</div>
	);
}

type ActivePhaseDetailsProps = {
	phase: Phase;
	item: WorkoutItem;
	settings: Settings;
	primaryText: string;
	caption: string;
	nextLabel: string;
	progress: number;
};

function ActivePhaseDetails(props: ActivePhaseDetailsProps) {
	const tone = () => activePhaseTone(props.phase);

	return (
		<div class="mt-3 grid gap-3 border-t border-[#d9d5ca] pt-3">
			<div class="grid gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:items-end">
				<div>
					<div class={`text-xs font-bold tracking-[0.08em] uppercase ${tone().label}`}>
						{props.phase.type === "break" ? "Break" : "Active"}
					</div>
					<div class="mt-1 text-4xl leading-none font-black tracking-normal tabular-nums">
						{props.primaryText}
					</div>
					<div class="mt-1 text-sm text-[#62605a]">{props.caption}</div>
				</div>
				<div class={`grid grid-cols-3 overflow-hidden rounded-lg border text-sm ${tone().panel}`}>
					<div class="px-3 py-2">
						<div class="text-xs font-bold text-[#62605a] uppercase">Round</div>
						<div class="font-extrabold">
							{props.phase.rounds > 1 ? `${props.phase.round} / ${props.phase.rounds}` : "1 / 1"}
						</div>
					</div>
					<div class="border-x border-[#d9d5ca] px-3 py-2">
						<div class="text-xs font-bold text-[#62605a] uppercase">Target</div>
						<div class="font-extrabold tabular-nums">{props.phase.targetLabel}</div>
					</div>
					<div class="px-3 py-2">
						<div class="text-xs font-bold text-[#62605a] uppercase">Next</div>
						<div class="font-extrabold">{props.nextLabel}</div>
					</div>
				</div>
			</div>
			<p class="m-0 text-sm leading-snug text-[#62605a]">{props.phase.detail}</p>
			<div class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
				<div class="rounded-lg border border-[#d9d5ca] bg-white px-3 py-2">
					<div class="text-xs font-bold text-[#62605a] uppercase">Work</div>
					<div class="font-extrabold tabular-nums">{itemTargetLabel(props.item)}</div>
				</div>
				<div class="rounded-lg border border-[#d9d5ca] bg-white px-3 py-2">
					<div class="text-xs font-bold text-[#62605a] uppercase">Rounds</div>
					<div class="font-extrabold">{props.item.rounds}</div>
				</div>
				<div class="rounded-lg border border-[#d9d5ca] bg-white px-3 py-2">
					<div class="text-xs font-bold text-[#62605a] uppercase">Round Break</div>
					<div class="font-extrabold tabular-nums">
						{props.item.rounds > 1
							? formatDuration(effectiveRoundBreakSeconds(props.item, props.settings))
							: "None"}
					</div>
				</div>
				<div class="rounded-lg border border-[#d9d5ca] bg-white px-3 py-2">
					<div class="text-xs font-bold text-[#62605a] uppercase">Break</div>
					<div class="font-extrabold tabular-nums">
						{effectiveItemBreakSeconds(props.item, props.settings)
							? formatDuration(effectiveItemBreakSeconds(props.item, props.settings))
							: "None"}
					</div>
				</div>
			</div>
			<Show when={props.phase.type !== "count"}>
				<div class="h-2 overflow-hidden rounded-full bg-[#e2ded3]">
					<div
						class={`h-full rounded-full transition-[width] ${tone().progress}`}
						style={{ width: `${(props.progress / 360) * 100}%` }}
					/>
				</div>
			</Show>
		</div>
	);
}

type WorkoutItemListItemProps = {
	item: WorkoutItem;
	activePhase?: Phase;
	settings: Settings;
	index: number;
	cardRef?: (element: HTMLLIElement) => void;
	isActive: boolean;
	isPast: boolean;
	primaryText: string;
	caption: string;
	nextLabel: string;
	progress: number;
};

function WorkoutVisualPanel(props: { item: WorkoutItem; isActive: boolean }) {
	const sizeClass = () => (props.isActive ? "h-full min-h-48 w-full" : "h-16 w-16");
	const visual = () => props.item.visual;

	return (
		<div
			class={`relative grid shrink-0 place-items-center overflow-hidden rounded-2xl border ${sizeClass()} ${
				visualToneClasses[visual().tone]
			}`}
			aria-label={visual().imageAlt ?? props.item.name}
		>
			<Show
				when={visual().imageUrl}
				fallback={
					<>
						<div class="absolute inset-x-2 bottom-2 h-2 rounded-full bg-white/35" />
						<div class="absolute top-2 right-2 h-5 w-5 rounded-full bg-white/35" />
						<span class={`relative font-black tracking-normal ${props.isActive ? "text-4xl" : "text-lg"}`}>
							{visual().label}
						</span>
					</>
				}
			>
				{(imageUrl) => (
					<img
						alt={visual().imageAlt ?? props.item.name}
						class="h-full w-full object-cover"
						decoding="async"
						loading="lazy"
						src={imageUrl()}
					/>
				)}
			</Show>
		</div>
	);
}

function WorkoutItemListItem(props: WorkoutItemListItemProps) {
	const rowTone = () => {
		if (props.isActive) return `relative z-10 text-[#151515] ${activePhaseTone(props.activePhase).row}`;
		if (props.isPast) return "border-[#d9d5ca] bg-white/55 text-[#9a968c] opacity-45";
		return "border-[#d9d5ca] bg-white/65 text-[#7d796f] opacity-65";
	};
	const markerTone = () => {
		if (props.isActive) return activePhaseTone(props.activePhase).marker;
		if (props.isPast) return "bg-[#d9d5ca] text-[#62605a]";
		return "bg-[#ece8dc] text-[#62605a]";
	};
	const typeTone = () => {
		if (props.item.mode === "timer") return "bg-[#0f766e]/10 text-[#0f766e]";
		return "bg-[#ece8dc] text-[#62605a]";
	};
	const itemBreakText = () => {
		const parts = [`${props.item.rounds} ${props.item.rounds === 1 ? "round" : "rounds"}`];
		if (props.item.rounds > 1) {
			parts.push(`round break ${formatDuration(effectiveRoundBreakSeconds(props.item, props.settings))}`);
		}
		const itemBreak = effectiveItemBreakSeconds(props.item, props.settings);
		parts.push(itemBreak ? `break ${formatDuration(itemBreak)}` : "no break");
		return parts.join(" · ");
	};

	return (
		<li
			ref={props.cardRef}
			class={`h-full snap-center shrink-0 overflow-hidden rounded-[22px] border shadow-[0_10px_28px_rgb(31_28_23/0.08)] transition-[opacity,background-color,border-color] duration-200 ${
				props.isActive ? "w-[min(560px,70vw)] p-4" : "w-[300px] p-3"
			} ${rowTone()}`}
			aria-current={props.isActive ? "step" : undefined}
		>
			<Show
				when={props.isActive}
				fallback={
					<>
						<div class="grid grid-cols-[34px_auto_minmax(0,1fr)] items-center gap-3">
							<span class={`grid h-[30px] w-[30px] place-items-center rounded-full text-xs font-extrabold ${markerTone()}`}>
								{props.index + 1}
							</span>
							<WorkoutVisualPanel item={props.item} isActive={false} />
							<div class="min-w-0">
								<div class="flex min-w-0 items-center gap-2">
									<span class="truncate text-lg leading-tight font-extrabold">{props.item.name}</span>
									<span class={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${typeTone()}`}>
										{props.item.mode}
									</span>
								</div>
								<div class="mt-1 text-xs leading-snug font-bold text-[#62605a] opacity-70">
									{itemBreakText()}
								</div>
							</div>
						</div>
						<div class="col-start-3 mt-3 rounded-lg border border-[#d9d5ca] bg-white/80 px-3 py-2 text-left text-base font-bold whitespace-nowrap text-[#151515] tabular-nums">
							{itemTargetLabel(props.item)}
						</div>
					</>
				}
			>
				<div class="grid h-full gap-4 md:grid-cols-[minmax(0,1fr)_minmax(180px,32%)]">
					<div class="min-w-0">
						<div class="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3">
							<span class={`grid h-10 w-10 place-items-center rounded-full text-base font-extrabold ${markerTone()}`}>
								{props.index + 1}
							</span>
							<div class="min-w-0">
								<div class="flex min-w-0 flex-wrap items-center gap-2">
									<span class="text-2xl leading-tight font-extrabold tracking-normal">{props.item.name}</span>
									<span class={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${typeTone()}`}>
										{props.item.mode}
									</span>
								</div>
								<div class="mt-1 text-xs leading-snug font-bold text-[#62605a] opacity-100">
									{itemBreakText()}
								</div>
								<Show when={props.activePhase}>
									<div class={`mt-1 text-xs font-bold ${activePhaseTone(props.activePhase).label}`}>
										{props.activePhase!.type === "break"
											? props.activePhase!.name
											: `Round ${props.activePhase!.round} of ${props.activePhase!.rounds}`}
									</div>
								</Show>
							</div>
							<div class="text-right text-2xl font-bold whitespace-nowrap text-[#151515] tabular-nums">
								{itemTargetLabel(props.item)}
							</div>
						</div>
						<Show when={props.activePhase}>
							<ActivePhaseDetails
								phase={props.activePhase!}
								item={props.item}
								settings={props.settings}
								primaryText={props.primaryText}
								caption={props.caption}
								nextLabel={props.nextLabel}
								progress={props.progress}
							/>
						</Show>
					</div>
					<WorkoutVisualPanel item={props.item} isActive />
				</div>
			</Show>
		</li>
	);
}

export default function CounterApp() {
	const [dayIndex, setDayIndex] = createSignal(0);
	const [settings, setSettings] = createSignal<Settings>(DEFAULT_SETTINGS);
	const [settingsOpen, setSettingsOpen] = createSignal(false);
	const [deviceOpen, setDeviceOpen] = createSignal(false);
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
	let carouselElement: HTMLUListElement | null = null;
	const itemElements: HTMLLIElement[] = [];

	const workout = createMemo(() => workouts[dayIndex()] ?? workouts[0]);
	const phases = createMemo(() => buildPhases(workout(), settings()));
	const phase = createMemo(() => phases()[phaseIndex()]);
	const activeItemIndex = createMemo(() => phase()?.sourceItemIndex ?? workout().items.length);
	const activeWorkoutItem = createMemo(() => {
		const currentPhase = phase();
		if (!currentPhase) return undefined;
		return workout().items[currentPhase.sourceItemIndex];
	});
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

	createEffect(() => {
		const index = activeItemIndex();
		const centerActiveCard = () => {
			const card = itemElements[index];
			if (!carouselElement || !card) return;

			carouselElement.scrollTo({
				left: card.offsetLeft - (carouselElement.clientWidth - card.offsetWidth) / 2,
				behavior: "smooth",
			});
		};

		requestAnimationFrame(centerActiveCard);
	});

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
			new Notification("Workout Timer", { body: message, tag: "counter-phase" });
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

	function togglePhase() {
		if (mode() === "running") {
			pausePhase();
			return;
		}

		void startPhase();
	}

	async function goToPhase(nextIndex: number) {
		const currentPhases = phases();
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

	async function nextPhase() {
		await goToPhase(phaseIndex() + 1);
	}

	async function nextSlide() {
		const currentPhase = phase();
		if (!currentPhase) {
			await goToPhase(phaseIndex() + 1);
			return;
		}

		const nextItemPhaseIndex = phases().findIndex(
			(phaseItem, index) => index > phaseIndex() && phaseItem.sourceItemIndex > currentPhase.sourceItemIndex,
		);
		await goToPhase(nextItemPhaseIndex === -1 ? phases().length : nextItemPhaseIndex);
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
		if (mode() === "running") return currentPhase.type === "break" ? `${currentPhase.name} running` : "Running";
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
						Workout Timer
					</h1>
				</div>
				<div class="flex items-center gap-2" aria-live="polite">
					<button
						aria-label="Open device information"
						class={buttonClass("icon", "relative h-11 w-11 p-0")}
						title={`${wakeLockStatus().text}. ${installedStatus().text}.`}
						type="button"
						onClick={() => setDeviceOpen(true)}
					>
						<ControlIcon name="bell" />
						<span
							class={`absolute top-2 right-2 h-2 w-2 rounded-full ${dotClasses[wakeLockStatus().kind]}`}
							aria-hidden="true"
						/>
					</button>
					<button
						aria-label="Open timer settings"
						class={buttonClass("icon", "h-11 w-11 p-0")}
						type="button"
						onClick={() => setSettingsOpen(true)}
					>
						<ControlIcon name="settings" />
					</button>
				</div>
			</header>

			<section class="grid items-start gap-4" aria-label="Workout timer">
				<section
					class="min-w-0 rounded-lg border border-[#d9d5ca] bg-white/85 p-4 shadow-[0_16px_42px_rgb(31_28_23/0.12)] sm:p-5"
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

					<Show
						when={phase()}
						fallback={
							<Show when={mode() === "done"}>
								<section
									class="sticky top-3 z-30 mb-3 rounded-2xl border border-[#79b7ad] bg-[#f0fdfa]/95 p-3 shadow-[0_10px_26px_rgb(31_28_23/0.14)] backdrop-blur"
									aria-label="Workout complete"
								>
									<div class="mb-2 flex items-center justify-between gap-3 text-sm">
										<span class="font-extrabold text-[#151515]">Workout Complete</span>
										<span class="min-w-0 truncate text-right font-bold text-[#62605a]">
											{workout().focus}
										</span>
									</div>
									<button
										class={buttonClass("primary", "min-h-11 w-full px-3 text-base font-extrabold")}
										type="button"
										onClick={() => void resetWorkout()}
									>
										<ControlIcon name="reset" />
										<span>Restart Workout</span>
									</button>
								</section>
							</Show>
						}
					>
						{(activePhase) => (
							<section
								class="sticky top-3 z-30 mb-3 rounded-2xl border border-[#d9d5ca] bg-white/95 p-3 shadow-[0_10px_26px_rgb(31_28_23/0.14)] backdrop-blur"
								aria-label="Workout controls"
							>
								<div class="mb-2 flex items-center justify-between gap-3 text-sm">
									<span class="font-extrabold text-[#151515]">Controls</span>
									<span class="min-w-0 truncate text-right font-bold text-[#62605a]">
										{activeWorkoutItem()?.name ?? activePhase().name}
									</span>
								</div>
								<PhaseActionButtons
									phase={activePhase()}
									mode={mode()}
									onToggle={togglePhase}
									onNext={() => void nextPhase()}
									onNextSlide={() => void nextSlide()}
									onReset={() => void resetWorkout()}
								/>
							</section>
						)}
					</Show>

					<ul
						ref={(element) => {
							carouselElement = element;
						}}
						class="relative flex h-[620px] w-full min-w-0 max-w-full snap-x snap-mandatory items-stretch gap-6 overflow-x-auto overflow-y-hidden rounded-[24px] border border-[#d9d5ca] bg-[#8b8985] px-[calc(50%-min(280px,35vw))] py-7 shadow-inner [scroll-padding-inline:calc(50%-min(280px,35vw))] [scrollbar-width:none] sm:h-[560px] md:h-[500px] [&::-webkit-scrollbar]:hidden"
					>
						<For each={workout().items}>
							{(workoutItem, index) => {
								const isActive = createMemo(() => index() === activeItemIndex());
								const isPast = createMemo(() => index() < activeItemIndex());
								const currentPhase = createMemo(() => (isActive() ? phase() : undefined));
								return (
									<WorkoutItemListItem
										item={workoutItem}
										activePhase={currentPhase()}
										settings={settings()}
										index={index()}
										cardRef={(element) => {
											itemElements[index()] = element;
										}}
										isActive={isActive()}
										isPast={isPast()}
										primaryText={phasePrimaryText(currentPhase())}
										caption={phaseCaption(currentPhase())}
										nextLabel={currentPhase() ? nextBreakLabel(currentPhase()!) : "No break"}
										progress={progress()}
									/>
								);
							}}
						</For>
					</ul>
				</section>
			</section>
			<Show when={settingsOpen()}>
				<SettingsModal
					settings={settings()}
					onChange={setSettings}
					onClose={() => setSettingsOpen(false)}
				/>
			</Show>
			<Show when={deviceOpen()}>
				<DeviceModal
					capabilities={capabilities()}
					standalone={standalone()}
					onClose={() => setDeviceOpen(false)}
				/>
			</Show>
		</main>
	);
}
