Reviews and fixes motion: transitions, enter and exit, layout animation, drag and performance.

# Motion

This skill decides whether an element should move and gives the values and recipes for when it should. It covers transitions, springs, enters and exits, icon swaps, shared layout animation, animated height and drag.

## Less motion, exact values

The first question is whether to animate at all, and the answer is often no. Add motion where the request asks for it or a principle here calls for it. Removing an animation is a valid fix.

The values come in two kinds. The press scale, the icon cross-fade, the stagger and the spring bounce are exact, so `0.96` is not `0.95`. The duration, scale and distance tables are starting points for desktop web. Adjust them by eye for the element's size and the distance it travels. Full-screen transitions on mobile run longer and travel farther.

Keep the project's motion library, tokens and curves, and match its motion language wherever no principle here gives a value. A deliberate and consistent project convention is a preference and not a finding. That covers a value too, so a project that presses to `0.95` on every button keeps it. The same detail done two ways within the project is a finding.

The reduced-motion requirement, pause controls and the single-pointer alternative to a drag belong to `better-accessibility`. Surfaces, icon weight and color and hover gating belong to `better-ui`. The layout an animation moves between belongs to `better-layout`.

## How often it is seen decides whether it moves

Keystrokes, row hovers and the content behind a tab change instantly, or with a transition of `150ms` or less on `opacity` or `background-color`. A tab's indicator may still travel between tabs. See [transitions.md](transitions.md#high-frequency-motion).

A menu people open many times a day skips its opening animation and animates only as it closes. A context menu and a command menu count, and a menu on a settings page does not. Reserve expressive motion for infrequent moments such as a view's first load, a success state or an empty state.

Every animated state change also leaves a static cue in the form of a color, icon or label. Motion is never the only feedback channel.

## Transitions, not keyframes, for interactive state

Drive interactive state changes with CSS transitions or a motion library's springs, which retarget when the user reverses mid-flight. Keyframes run a fixed timeline and cannot reverse, so reserve them for sequences that run once. See [transitions.md](transitions.md).

## Duration follows size

Small elements move fast and large ones take longer:

| Element | Enter |
| --- | --- |
| Tooltips and other small elements | `150ms` |
| Dropdowns and menus | `250ms` |
| Modals, drawers and panels | `350ms`–`450ms` |

An exit runs shorter than its enter, so a dropdown that opens in `250ms` closes in `150ms`.

## Ease out, and spring what has weight

Enters, exits and state changes take `ease-out`. Loading indicators and other continuous loops take `linear`. A sheet opening, a shape morphing, a drag settling and a slider thumb take a spring, because they imitate a physical object.

A color or opacity change never takes a spring, since nobody can see the difference. CSS has no practical spring. Without a motion library, stand in with `cubic-bezier(0.2, 0, 0, 1)` at the same duration.

## Springs take a duration and no bounce

Write a spring as `{ type: "spring", duration: 0.3, bounce: 0 }`, and bounce is always `0`. Use `0.3` for small swaps, `0.4` for a tab indicator and `0.45` for a drawer.

Where one surface shares a spring, set it once on `MotionConfig` and leave `transition` off the children. See [transitions.md](transitions.md#one-transition-for-the-surface).

## Scale shrinks as the element grows

A tooltip or dropdown enters from `0.96` or `0.97`. A modal or panel enters from `0.98` or `0.99`, because a large surface scaling from `0.95` changes too much of the screen. A modal or panel exits to `0.99`, a smaller change than its enter.

## Scale from the trigger

Set `transform-origin` toward the element that opened the popup, never the default center. Base UI and Radix publish that side as a CSS variable. A badge or indicator in a corner scales from that corner. A dialog centered on the screen keeps the center. See [enter-exit.md](enter-exit.md#origin-from-the-trigger).

## Movement shows where it came from

Travel only far enough to show direction:

| Movement | Distance |
| --- | --- |
| A text swap | `4px` |
| A page transition | `8px` |
| Dropdowns, tooltips and most elements | `8px`–`32px` |
| Sheets and side panels | Up to `70%` of their own width or height |

A dropdown moves away from its trigger, a panel enters from the side it was opened from and a tab indicator travels between the two tabs.

## Press scales to 0.96

A pressed button scales to `0.96` over `150ms` with `ease-out`, and a disabled one never scales. Give the button an opt-out where the motion would distract, through the component's existing variant API or a `static` prop. See [recipes for CSS, Tailwind and Motion](transitions.md#scale-on-press).

## Stagger infrequent entrances by 100ms

Where sequence communicates hierarchy in a staged entrance, split the content into semantic chunks such as title, description and actions. Stagger them `100ms` apart, each entering with opacity, `4px` of blur and `12px` of `translateY` over `300ms` with `ease-out`. Never stagger routine interactions. See [enter-exit.md](enter-exit.md).

## Exits are shorter and smaller than enters

Exit with opacity, `4px` of blur and a fixed `-12px` `translateY` over `150ms` with `ease-out`, never the full container height. Slide fully out only where the destination carries meaning, such as a drawer closing. Remove the element instantly where motion adds no information. See [enter-exit.md](enter-exit.md#exit-animations).

## Skip state animations on first render

Set `initial={false}` on an `AnimatePresence` that wraps a state swap, so the default state does not animate in on mount. Never set it around an intentional entrance such as a staggered hero. See [transitions.md](transitions.md#skip-animation-on-page-load).

## Cross-fade contextual icons with exact values

Where an icon swaps on an infrequent state change, such as play to pause or copy to copied, cross-fade it. Scale runs `0.25` to `1`, opacity `0` to `1` and blur `4px` to `0px`. With a motion library, use the `0.3` spring. Without one, keep both icons in the DOM and cross-fade over `300ms` with `cubic-bezier(0.2, 0, 0, 1)`.

A tab's icon swap and the actions a row reveals on hover fall under **How often it is seen decides whether it moves**. Both recipes are in [icon-transitions.md](icon-transitions.md).

## One layoutId per shared element

Motion animates between two elements that share a `layoutId`, even when they render in different places with different sizes. Give each pair its own id. Unrelated elements that share one, such as list rows or two tab groups, animate into each other.

The two may be mounted together. Where the origin stays on the page, as a card does behind its dialog, Motion cross-fades them. Wrap the new element in `AnimatePresence` so it animates back to the origin on close.

Leave `initial` and `exit` off an element with a `layoutId`, because they run during the move. Pass a value that differs between the two states, such as `borderRadius`, through `animate` and never a class. See [layout-animation.md](layout-animation.md).

## Choose the AnimatePresence mode by where the children sit

| Mode | Use |
| --- | --- |
| `sync`, the default | The children occupy different places and can animate at once |
| `wait` | The new child may enter only after the old one has left |
| `popLayout` | The children cross-fade in the same place |

A child that swaps for another carries a `key` that changes with the state, because the key change is what runs the exit and the enter. A single child that mounts and unmounts needs none. See [layout-animation.md](layout-animation.md#presence-modes).

## Measure the content to animate height

A container whose content changes stays at `height: auto` on both sides, so it snaps to the new size. Measure an inner wrapper with a `ResizeObserver` and animate the outer element to that number.

The measuring `ref` goes on the inner wrapper, never on the element whose height animates. The measurement is `0` until the content mounts, so give the first state a fixed height. Skip the animation where the content changes on every keystroke, such as a results list. See [layout-animation.md](layout-animation.md#animated-height).

## A drag ends where you decide

A row that snaps open and closed sets `dragMomentum={false}`, so it lands on a snap point and never where velocity throws it. Set `dragConstraints` to the outermost snap points and `dragElastic` to `0.05`. On release, animate to the nearest snap point with a spring. The commit threshold is half the distance to that point. See [drag.md](drag.md).

Prefer Motion's gesture props over hand-wired pointer events. `whileTap` also fires on the Enter key, and `whileHover` ignores touch. The table is in [drag.md](drag.md#gesture-props).

## Gate motion behind the reduced-motion preference

`better-accessibility` owns the requirement. Where a recipe in the reference files shows only the full-motion form, add this gate when you use it. A global reduced-motion reset in the project's stylesheet counts as the gate for CSS transitions and animations. It never reaches a Motion component, which needs `MotionConfig` or `useReducedMotion()`. Run movement, blur and entrance or exit scale only under `prefers-reduced-motion: no-preference`. The press scale stays, because it is brief feedback and not travel. Under reduced motion, replace them with an opacity cross-fade rather than removing the element instantly. Recipes for CSS, Tailwind and Motion are in [transitions.md](transitions.md#reduced-motion-fallback).

## Suppress transitions on theme switch

Disable every transition for the theme swap, force a style flush and restore transitions after the next frame. Otherwise every color transition fires at once and the switch smears. See the [recipe](transitions.md#suppress-transitions-on-theme-switch).

## Transition only what changes

Name the exact properties, as in `transition-property: scale, opacity`, and never `all`. Animate `transform`, `opacity`, `filter` and `clip-path`, which skip layout. Measured height is the one layout property worth animating. See [performance.md](performance.md).

## will-change fixes a jump you have seen

Add `will-change` only after you see the first frame stutter, or the element shift by `1px`–`2px` as its animation starts or settles. That shift shows most in Safari on iOS. Name the property you animate: `scale` for `scale`, `transform` for `transform`. Limit it to transform properties, `opacity` and `filter`, and never use `all`. See [performance.md](performance.md#use-will-change-sparingly).

## Load only the Motion features in use

Where the project wraps the app in `LazyMotion`, use the `m` components from `motion/react-m` and check which feature set it loads. Shared layout animation and drag need `domMax`, and do nothing under `domAnimation`. The feature sets are in [performance.md](performance.md#lazy-motion).

## Slow it down before you call it done

Speed hides flaws. Replay every animation you built or changed at a tenth of its speed and step through it, then fix what shows and check again at full speed. The flaws to look for and the ways to slow each kind of animation are in [slow-motion.md](slow-motion.md).

## Before you finish

| Detection | Fix |
| --- | --- |
| `transition-all` or `transition: all` | Name the changing properties |
| `animation:` set on `:hover`, `.open` or another toggled class | A transition on the same properties |
| `active:scale-95`, `scale-90` or `whileTap` below `0.96`, in a project with no single press value | `0.96` |
| `:active` scale with no `:disabled` exclusion | `:not(:disabled):active`, or `enabled:active:` on an element that is never a link |
| `bounce:` set to anything but `0` | `bounce: 0` |
| A spring on a transition that changes only color or opacity | `ease-out` with a duration |
| A modal or panel entering from a `scale` below `0.98` | `0.98` |
| A popup anchored to a trigger with no `transform-origin`, or `origin-center` | The library's origin variable |
| An exit with the same duration and distance as its enter | `150ms` and a fixed `12px` |
| `opacity: 0` in a base rule that only an `animation` reveals | Hidden state in the `from` keyframe, `animation-fill-mode: both` |
| `translate`, `filter`, `motion.*`, `m.*` or a `scale` other than the press with no `prefers-reduced-motion`, `motion-safe:`, `MotionConfig` or global guard | Gate it and cross-fade opacity under reduced motion |
| A `motion.*` or `m.*` element whose only guard is a stylesheet reset | `MotionConfig reducedMotion="user"` |
| `filter` animated by Motion with `MotionConfig reducedMotion` as its only guard | Branch on `useReducedMotion()` |
| Color transitions plus a theme toggle with no `disableTransitionOnChange` or override | The theme-switch suppression recipe |
| `will-change: all`, or `will-change` on an element that never animates | Name the animated property or delete it |
| One `layoutId` on unrelated elements, such as list rows or two tab groups | An id for each pair, built from the item's key |
| `initial` or `exit` props on a `layoutId` element | Remove them, and keep `AnimatePresence` only where the origin stays mounted |
| A child of `AnimatePresence` that swaps for another with no `key` | Key it by the state |
| `height: "auto"` animated on a container whose children swap | The measured height |
| A measuring `ref` on the element whose height animates | An inner wrapper |
| A snapping drag with `dragMomentum` left on | `dragMomentum={false}` |
| `layoutId` or `drag` under `LazyMotion features={domAnimation}` | `domMax` |

## Reporting

**Verification.** Without a browser, read every animated state from the code with its properties, durations, easings and origin. With one, walk each state, reverse it mid-flight and replay it slowed as [slow-motion.md](slow-motion.md) describes. Report every check you could not run as `Not verified`.

A standalone review takes its severity ladder and format from [reporting.md](reporting.md).

---

## File: transitions.md

# Transitions

Recipes for interruptible transitions, press feedback, a shared spring, first-render behavior, theme switches and the reduced-motion fallback. Staged entrances and exits live in [enter-exit.md](enter-exit.md), and icon swaps in [icon-transitions.md](icon-transitions.md).

## Interruptible animations

| | CSS transitions | CSS keyframe animations |
| --- | --- | --- |
| **Behavior** | Interpolate toward the latest state | Run on a fixed timeline |
| **Interrupted** | Retarget mid-flight and reverse | Snap or restart from the beginning |
| **Use for** | Hover, toggle, open and close | Sequences that run once, such as enters and loading |

```css
/* Good: clicking again mid-animation reverses smoothly */
.drawer {
  transform: translateX(-100%);
  transition: transform 350ms ease-out;
}
.drawer.open {
  transform: translateX(0);
}

/* Bad: closing mid-animation snaps */
.drawer.open {
  animation: slideIn 350ms ease-out forwards;
}
```

## Scale on press

```css
.button {
  transition-property: scale;
  transition-duration: 150ms;
  transition-timing-function: ease-out;
}

.button:not(:disabled):active {
  scale: 0.96;
}
```

```tsx
// Tailwind
<button className="transition-transform duration-150 ease-out enabled:active:scale-[0.96]">
  Click me
</button>

// Motion
<motion.button
  whileTap={disabled ? undefined : { scale: 0.96 }}
  transition={{ duration: 0.15, ease: "easeOut" }}
  disabled={disabled}
>
  Click me
</motion.button>
```

`:enabled` never matches a link. A button that can render as `<a>` uses `:not(:disabled):active`, or `not-disabled:active:` in Tailwind 4.

### Static prop pattern

Where the button has no variant API to carry the opt-out, apply the scale class conditionally on a `static` prop:

```tsx
const tapScale = "enabled:active:scale-[0.96]";

function Button({ static: isStatic, className, children, ...props }) {
  return (
    <button
      className={cn(
        "transition-transform duration-150 ease-out",
        !isStatic && tapScale,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

// Usage
<Button>Click me</Button>           {/* scales on press */}
<Button static>Submit</Button>       {/* no scale */}
```

## One transition for the surface

`MotionConfig` sets the default transition for every `motion` element inside it. A child overrides it only where it differs, as a tab indicator at `0.4` does:

```tsx
<MotionConfig transition={{ type: "spring", duration: 0.3, bounce: 0 }}>
  <Dialog />
</MotionConfig>
```

## Skip animation on page load

The icon recipe in [icon-transitions.md](icon-transitions.md#motion) shows `initial={false}` used correctly. It suits icon swaps, toggles, tabs and segmented controls, anything with a default state on page load.

Setting it around a first-time entrance skips that entrance entirely. Check the component on a full page refresh before adding it.

```tsx
// Bad: initial={false} skips the staggered page enter
<AnimatePresence initial={false}>
  <motion.div initial="hidden" animate="visible" variants={...}>
    ...
  </motion.div>
</AnimatePresence>
```

## Suppress transitions on theme switch

Inject a stylesheet that turns off every transition, force a style flush so the new colors commit while it applies, then remove it after the next frame:

```tsx
"use client";

import { useEffect } from "react";

export function DisableThemeTransitions() {
  useEffect(() => {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");

    const handleChange = () => {
      const style = document.createElement("style");
      style.append(
        document.createTextNode(
          "*,*::before,*::after{transition:none !important}"
        )
      );
      document.head.append(style);

      void document.body.offsetHeight; // forces a synchronous style flush

      requestAnimationFrame(() => {
        requestAnimationFrame(() => style.remove());
      });
    };

    mql.addEventListener("change", handleChange);
    return () => mql.removeEventListener("change", handleChange);
  }, []);

  return null;
}
```

The new theme resolves while the override is still in the document, so no transition starts. The nested `requestAnimationFrame` removes the override only after that paint.

That covers the OS-level change. An in-app toggle needs the same steps around its own flip: apply the override, change the theme, flush and remove. `next-themes` ships this as `disableTransitionOnChange`.

## High-frequency motion

```css
/* Good: high-frequency hover gets a minimal transition */
.row:hover {
  background-color: var(--surface-hover);
  transition: background-color 100ms ease-out;
}

/* Bad: every hover replays a full entrance */
.row:hover .row-icon {
  animation: bounceIn 500ms;
}
```

## Reduced-motion fallback

The opacity fade runs for everyone, and movement, scale and blur join it only without the preference:

```css
.panel {
  transition: opacity 150ms ease-out;
}

@media (prefers-reduced-motion: no-preference) {
  .panel {
    transition-property: opacity, translate, scale, filter;
    transition-duration: 300ms;
  }
}
```

In Tailwind, prefix movement, scale and blur utilities with `motion-safe:`. In Motion, wrap the app in `<MotionConfig reducedMotion="user">`. It turns off transform and layout animations under the preference and keeps opacity. Blur still runs there, so branch on `useReducedMotion()` where a recipe animates `filter`.

---

## File: enter-exit.md

# Enter and exit animations

Recipes for staged entrances and the exits that follow them. For interactive state feedback see [transitions.md](transitions.md), and for icon swaps see [icon-transitions.md](icon-transitions.md).

## Enter animations

1. **Split** into semantic groups such as title, description and actions.
2. **Stagger** the groups `100ms` apart.
3. **Split a short display headline** into words, staggered `80ms` apart, where it should read word by word.
4. **Combine** `opacity`, `blur` and `translateY` for each group's enter.

### Motion

```tsx
const item = {
  hidden: { opacity: 0, y: 12, filter: "blur(4px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.3, ease: "easeOut" },
  },
};

function PageHeader() {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{ visible: { transition: { staggerChildren: 0.1 } } }}
    >
      <motion.h1 variants={item}>Welcome</motion.h1>
      <motion.p variants={item}>A description of the page.</motion.p>
      <motion.div variants={item}>
        <Button>Get started</Button>
      </motion.div>
    </motion.div>
  );
}
```

Recent Motion versions deprecate `staggerChildren` in favor of `delayChildren: stagger(0.1)`. Use the one the installed version documents.

### CSS

The hidden state lives in the `from` keyframe, so an item whose animation never runs stays visible. Reduced motion keeps only the opacity keyframe.

```css
.stagger-item {
  animation: fade-in 300ms ease-out both;
}

@media (prefers-reduced-motion: no-preference) {
  .stagger-item {
    animation-name: fade-in-up;
  }
}

.stagger-item:nth-child(2) { animation-delay: 100ms; }
.stagger-item:nth-child(3) { animation-delay: 200ms; }

@keyframes fade-in {
  from { opacity: 0; }
}

@keyframes fade-in-up {
  from {
    opacity: 0;
    transform: translateY(12px);
    filter: blur(4px);
  }
}
```

### Entering from display: none

A popover, dialog or element toggled from `display: none` has no previous style to transition from. `@starting-style` supplies one, and `transition-behavior: allow-discrete` keeps it rendered through the exit. The open state's duration applies on enter and the closed state's on exit.

```css
[popover] {
  opacity: 0;
  transition-property: opacity, display, overlay;
  transition-duration: 150ms;
  transition-timing-function: ease-out;
  transition-behavior: allow-discrete;
}

[popover]:popover-open {
  opacity: 1;
  transition-duration: 250ms;
}

@starting-style {
  [popover]:popover-open {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: no-preference) {
  [popover] {
    translate: 0 12px;
    transition-property: opacity, translate, display, overlay;
  }

  [popover]:popover-open {
    translate: 0 0;
  }

  @starting-style {
    [popover]:popover-open {
      translate: 0 12px;
    }
  }
}
```

`@starting-style` and discrete `display` transitions are Baseline 2024. `overlay` is Chromium only, and browsers without support show and hide instantly.

## Origin from the trigger

The popup scales from the side its trigger sits on. Positioning libraries publish that side as a variable, so the origin follows when the popup flips:

```css
/* Base UI */
.popup {
  transform-origin: var(--transform-origin);
}

/* Radix */
.popover-content {
  transform-origin: var(--radix-popover-content-transform-origin);
}
```

Radix names the variable after the component, as in `--radix-dropdown-menu-content-transform-origin` and `--radix-tooltip-content-transform-origin`. Without a library, set it by hand, such as `transform-origin: top left` for a menu that opens below the left edge of its button.

## Menus opened all day

A context menu or a command menu opens at once and animates only as it closes. With Base UI, style the ending state and leave the starting state alone:

```css
.popup {
  transition: opacity 150ms ease-out, scale 150ms ease-out;
}

.popup[data-ending-style] {
  opacity: 0;
  scale: 0.99;
}
```

## Exit animations

### Subtle exit

```tsx
<motion.div
  exit={{
    opacity: 0,
    y: -12,
    filter: "blur(4px)",
    transition: { duration: 0.15, ease: "easeOut" },
  }}
>
  {content}
</motion.div>
```

### Full exit

Slide fully out only where the destination carries meaning, such as a card returning to a list or a drawer closing:

```tsx
<motion.div
  exit={{
    opacity: 0,
    x: "-100%",
    transition: { duration: 0.2, ease: "easeOut" },
  }}
>
  {content}
</motion.div>
```

### Good and bad

```css
/* Good: subtle exit */
.item-exit {
  opacity: 0;
  transform: translateY(-12px);
  transition: opacity 150ms ease-out, transform 150ms ease-out;
}

/* Bad: dramatic exit that steals focus */
.item-exit {
  opacity: 0;
  transform: translateY(-100%) scale(0.5);
  transition: all 400ms ease-out;
}

/* Sometimes correct: remove at once when motion adds no information */
.item-exit {
  display: none;
}
```

---

## File: layout-animation.md

# Layout animation

Recipes for shared layout animation, `AnimatePresence` modes and animated height with Motion. Enter and exit values live in [enter-exit.md](enter-exit.md).

## Shared layout animation

Each state renders its own element, and the elements share a `layoutId`. Motion measures both and animates from one to the other, so nothing is moved by hand.

```tsx
function Card({ expanded }) {
  return expanded ? (
    <motion.div className="absolute inset-4" layoutId="card" />
  ) : (
    <motion.div className="size-16" layoutId="card" />
  );
}
```

Several elements can move at once when each pair has its own id, as in `circle-1`, `circle-2` and `circle-3`. Unrelated elements that share an id animate into each other, so build ids in a list from the item's key.

### Values that differ between states

Position and size come from each state's classes. A value Motion has to interpolate through the move, such as the radius, goes through `animate`:

```tsx
<motion.div
  animate={{ borderRadius: expanded ? "8px" : "32px" }}
  className={cn("absolute bg-surface", expanded ? "inset-4" : "size-8")}
  layoutId="card"
/>
```

### With AnimatePresence

Content that fades while the shared element moves sits inside `AnimatePresence`. A shared element that swaps one state for the other sits outside it:

```tsx
<AnimatedCircle layoutId="circle-1" />

<AnimatePresence>
  {showArrows && (
    <motion.div
      animate={{ opacity: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, filter: "blur(4px)" }}
      initial={{ opacity: 0, filter: "blur(4px)" }}
      key="arrows"
    />
  )}
</AnimatePresence>

<AnimatedCircle layoutId="circle-2" />
```

A `layoutId` element runs its `initial` and `exit` during the move, and an opacity exit makes it fade mid-flight. Give it neither.

### Tab indicator

Render the indicator only inside the active tab and let the shared id carry it across. The label sits above it:

```tsx
<div role="tablist">
  {tabs.map((tab) => (
    <button
      aria-selected={active === tab}
      className="relative"
      key={tab}
      onClick={() => setActive(tab)}
      role="tab"
      type="button"
    >
      {active === tab && (
        <motion.div
          className="absolute inset-0 rounded-xl bg-surface-active"
          layoutId="tab-indicator"
          transition={{ type: "spring", duration: 0.4, bounce: 0 }}
        />
      )}
      <span className="relative z-10">{tab}</span>
    </button>
  ))}
</div>
```

Two tab groups on one page need two different ids.

### Card to dialog

The card and the dialog popup are separate components that share a `layoutId`, and the card stays mounted behind the dialog. Motion cross-fades two mounted elements that share an id. `AnimatePresence` keeps the popup in the DOM on close until it has animated back to the card:

```tsx
<motion.button layoutId={`card-${id}`} onClick={() => setOpen(true)} />

<AnimatePresence>
  {open && <motion.div layoutId={`card-${id}`} />}
</AnimatePresence>
```

The popup takes no `initial` or `exit` props. Keep the project's dialog primitive for focus and dismissal, and render the popup as a `motion` element.

## Presence modes

In `sync` both children take up space while they overlap, which is why two children in the same place need `popLayout`.

A cross-fade between steps of one dialog uses `popLayout`, opacity and a small scale:

```tsx
<AnimatePresence initial={false} mode="popLayout">
  <motion.div
    animate={{ opacity: 1, scale: 1 }}
    exit={{ opacity: 0, scale: 0.98 }}
    initial={{ opacity: 0, scale: 0.98 }}
    key={step}
  >
    <StepContent step={step} />
  </motion.div>
</AnimatePresence>
```

`popLayout` positions the exiting child absolutely, so the parent needs a `position` other than `static`. A custom component used as the direct child has to pass its `ref` to the DOM node.

## Animated height

The outer element animates to a measured number and the inner wrapper is what gets measured:

```tsx
const [ref, bounds] = useMeasure({ offsetSize: true });

<motion.div animate={{ height: step === "default" ? 388 : bounds.height }}>
  <div ref={ref}>{content}</div>
</motion.div>
```

`bounds.height` is `0` until the content mounts and is measured. A dialog that opens on a measured height therefore grows from nothing, which is why the first state above takes a fixed number.

Where the project has no measuring hook, this one is enough:

```tsx
import { useEffect, useState } from "react";

export function useMeasure<T extends HTMLElement>({ offsetSize = false } = {}) {
  const [node, setNode] = useState<T | null>(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!node) return;

    const update = () => {
      if (offsetSize) {
        setBounds({ width: node.offsetWidth, height: node.offsetHeight });
        return;
      }
      const { width, height } = node.getBoundingClientRect();
      setBounds({ width, height });
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, offsetSize]);

  return [setNode, bounds] as const;
}
```

`offsetSize` reads the layout size. `getBoundingClientRect` reads the painted size, which is wrong while an ancestor is scaling in.

---

## File: icon-transitions.md

# Icon transitions

Cross-fade recipes for an icon that swaps on a state change, with and without a motion library. Icon weight, color and direction belong to `better-ui`.

## Which library

Check the project's `package.json`. Import from `"motion/react"` when `motion` is installed, or `"framer-motion"` when that is. Where both exist, follow the imports the component or its nearest peers already use. Where neither is present, use the CSS cross-fade and never add a dependency just for icon transitions.

## Motion

```tsx
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

function IconButton({ isActive, icon: Icon }) {
  const reduce = useReducedMotion();
  const hidden = reduce ? { opacity: 0 } : { opacity: 0, scale: 0.25, filter: "blur(4px)" };
  const shown = reduce ? { opacity: 1 } : { opacity: 1, scale: 1, filter: "blur(0px)" };
  return (
    <button className="relative">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          className="inline-flex"
          key={isActive ? "active" : "inactive"}
          initial={hidden}
          animate={shown}
          exit={hidden}
          transition={{ type: "spring", duration: 0.3, bounce: 0 }}
        >
          <Icon />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
```

The wrapper is `inline-flex` because a transform does nothing on an inline box. `initial={false}` keeps the default icon from animating in on mount. `useReducedMotion()` drops scale and blur under the preference, so only the opacity cross-fade runs.

Where the icon jumps a pixel as the swap starts or settles, add `will-change: transform` to the icon and to its `motion` wrapper.

## CSS, both icons in the DOM

Both icons stay mounted in one grid cell, so enter and exit both animate and the larger icon sets the size. The `motion-reduce:` classes leave only the opacity fade under reduced motion.

```tsx
const layer = cn(
  "[grid-area:1/1] transition-[opacity,filter,scale] duration-300",
  "ease-[cubic-bezier(0.2,0,0,1)]",
  "motion-reduce:scale-100 motion-reduce:blur-[0px]"
);
const shown = "scale-100 opacity-100 blur-[0px]";
const hidden = "scale-[0.25] opacity-0 blur-[4px]";

function IconButton({ isActive, ActiveIcon, InactiveIcon }) {
  return (
    <button>
      <span className="grid place-items-center">
        <span className={cn(layer, isActive ? shown : hidden)}>
          <ActiveIcon />
        </span>
        <span className={cn(layer, isActive ? hidden : shown)}>
          <InactiveIcon />
        </span>
      </span>
    </button>
  );
}
```

Tailwind 4's `scale-*` utilities write the `scale` property, so `transition-[...scale]` animates them. Tailwind 3's write `transform`, so name `transform` in the transition instead.

## Which icons animate

| Animate | Don't animate |
| --- | --- |
| Infrequent state swaps such as play to pause, like to liked or copy to copied | Hover-revealed actions in list rows |
| Icons in a toolbar that appears on selection | Tab and navigation icon swaps |
| Loading and success indicators | Decorative or always-visible icons |

---

## File: drag.md

# Drag and gestures

Recipes for a drag that snaps, actions revealed by distance and Motion's gesture props. The single-pointer alternative every drag needs belongs to `better-accessibility`.

## A row that snaps

The outer container clips with `overflow: clip`, which hides the overflow without making it scrollable. The row inside carries the drag and one motion value for its offset:

```tsx
const SNAP = { left: -116, center: 0, right: 116 };
const THRESHOLD = 58;
const SPRING = { type: "spring", duration: 0.3, bounce: 0 } as const;

function Row({ children }) {
  const x = useMotionValue(0);

  const handleDragEnd = () => {
    const current = x.get();
    if (Math.abs(current) > THRESHOLD) {
      animate(x, current > 0 ? SNAP.right : SNAP.left, SPRING);
    } else {
      animate(x, SNAP.center, SPRING);
    }
  };

  return (
    <div className="overflow-clip">
      <motion.div
        drag="x"
        dragConstraints={{ left: SNAP.left, right: SNAP.right }}
        dragElastic={0.05}
        dragMomentum={false}
        onDragEnd={handleDragEnd}
        style={{ x }}
      >
        {children}
      </motion.div>
    </div>
  );
}
```

| Prop | What it sets |
| --- | --- |
| `drag="x"` | Locks the drag to one axis |
| `dragConstraints` | The farthest the row travels, here the outer snap points |
| `dragElastic` | How far the row stretches past a constraint, where `0.05` allows almost none |
| `dragMomentum={false}` | Removes the fling, so the release position alone decides the snap |

Keep the snap points and the threshold as named pixel constants. They are the values that get tuned by eye.

## Actions revealed by distance

Reveal each action as the row passes its own threshold, never all at once. Store how many actions are showing and never the raw offset, so the row re-renders only as it crosses a threshold:

```tsx
const [revealed, setRevealed] = useState(0);
useMotionValueEvent(x, "change", (latest) => {
  setRevealed(latest > 88 ? 2 : latest > 44 ? 1 : 0);
});

<ActionButton isVisible={revealed >= 1} label="Set reminder" />
<ActionButton isVisible={revealed >= 2} label="Mark as unread" />
```

```tsx
<motion.button
  animate={{ opacity: isVisible ? 1 : 0, scale: isVisible ? 1 : 0.5 }}
  aria-label={label}
  inert={!isVisible}
  initial={{ opacity: 0, scale: 0.5 }}
/>
```

An action at `opacity: 0` still takes focus and clicks, so `inert` removes it from the tab order and the hit area until it shows. React before 19 drops a boolean `inert`, so use `disabled` there.

A status dot that appears after the action completes scales from its own corner:

```tsx
<AnimatePresence>
  {isUnread && (
    <motion.div
      animate={{ opacity: 1, scale: 1 }}
      className="origin-bottom-right"
      exit={{ opacity: 0, scale: 0.75 }}
      initial={{ opacity: 0, scale: 0.75 }}
      key="unread"
      transition={{ type: "spring", duration: 0.3, bounce: 0 }}
    />
  )}
</AnimatePresence>
```

## Gesture props

| Prop | Fires | Worth knowing |
| --- | --- | --- |
| `whileHover` | While a pointer is over the element | Ignores touch, so it never latches after a tap |
| `whileTap` | From press to release on the same element | Fires on the Enter key too |
| `whileDrag` | While the element is dragged | Needs the `drag` prop |
| `whileFocus` | While the element has focus | Follows the `:focus-visible` rules |
| `whileInView` | While the element is in the viewport | `viewport={{ amount: 0.5 }}` sets how much must show |
| `onPan` | After the pointer moves `3px` while pressed | Has no `while` prop, so set state in `onPanStart` and `onPanEnd` |

Keep a `whileFocus` animation small. It supports the focus indicator `better-accessibility` requires and never replaces it.

A slider thumb, or anything else that follows the pointer and then settles, takes a spring.

---

## File: performance.md

# Performance

Recipes for transition specificity, compositing hints and loading Motion in parts.

## Transition only what changes

`transition: all` animates properties nobody meant to animate, such as colors on a theme flip. On layout properties such as `width` and `padding` it re-runs layout on every frame. Tailwind's bare `transition` is a curated list rather than `all`, and still covers more than most elements change.

```css
/* Good: only what changes */
.button {
  transition-property: scale, background-color;
  transition-duration: 150ms;
  transition-timing-function: ease-out;
}

/* Bad: everything */
.button {
  transition: all 150ms ease-out;
}
```

```tsx
// Good: explicit properties
<button className="transition-[scale,background-color] duration-150 ease-out">

// Bad: transition all
<button className="transition-all duration-150 ease-out">
```

In Tailwind 4, `transition-transform` covers `transform, translate, scale, rotate`, and in Tailwind 3 only `transform`. Use it when animating transforms alone. Mixing transform and other properties takes the bracket syntax, as in `transition-[scale,opacity,filter]`.

## Use will-change sparingly

`will-change` promotes an element to its own compositing layer ahead of time. Without it the browser promotes when the animation starts, and that one-time promotion can stutter on the first frame. Each extra layer costs memory, so never add it preemptively.

The same promotion can also move the element by `1px`–`2px` on the first or last frame, most visibly in Safari on iOS. `will-change: transform` keeps the layer for the whole animation and removes the jump.

```css
/* Good: names the property that animates */
.animated-card {
  will-change: scale, opacity;
}

/* Bad: never all */
.animated-card {
  will-change: all;
}

/* Bad: these never composite */
.animated-card {
  will-change: background-color, padding;
}
```

| Property | Worth `will-change` |
| --- | --- |
| `transform`, `translate`, `scale`, `rotate` | Yes |
| `opacity` | Yes |
| `filter` | Yes |
| `clip-path` | Rarely, since compositing it is not reliable across browsers |
| `top`, `left`, `width`, `height` | No |
| `background`, `border`, `color` | No |

`will-change` on a transform property or `filter` makes the element the containing block for its `position: fixed` descendants, so a fixed modal or tooltip inside it stops tracking the viewport. Any of these values also creates a stacking context, which can reorder `z-index` against siblings.

## Lazy Motion

`LazyMotion` loads Motion's features separately from the components, and the `m` components are the ones that work inside it:

```tsx
import { domMax, LazyMotion, MotionConfig } from "motion/react";
import * as m from "motion/react-m";

<LazyMotion features={domMax}>
  <MotionConfig reducedMotion="user">{children}</MotionConfig>
</LazyMotion>
```

| Feature set | Covers |
| --- | --- |
| `domAnimation` | Animations, variants, exits and the hover, tap and focus gestures |
| `domMax` | Everything in `domAnimation`, plus drag, pan and layout animation |

Follow what the project already does. Never add `LazyMotion` to a project that imports `motion` directly, since mixing the two loads the full bundle anyway.

---

## File: slow-motion.md

# Slow motion

How to slow an animation down and what to look for once it is slow.

## What shows up at a tenth of the speed

| Symptom | Usual cause |
| --- | --- |
| Text or an icon appears or vanishes at once while its container is still moving | The content is mounted and unmounted with no fade of its own |
| Content is clipped while the container grows | The content is added before the container has room |
| An empty gap sits in the container before it finishes shrinking | The content is removed before the container closes |
| The element jumps `1px`–`2px` on the first or last frame | The layer is promoted and dropped. See [performance.md](performance.md#use-will-change-sparingly) |
| A popup grows from its center while anchored to a trigger | No `transform-origin` |
| A shared element fades partway through its move | Its `layoutId` element carries `initial` or `exit` props |
| The height snaps on the first open and animates after | The first measurement was `0` |

Fade content over the same duration as the container it sits in, so neither finishes before the other.

## CSS transitions and animations

Chrome's Animations panel replays at `25%` and `10%` and lets you scrub. From a script, slow everything the browser itself is running:

```js
document.getAnimations().forEach((animation) => {
  animation.playbackRate = 0.1;
});
```

Run it right after triggering the state change, since it reaches only animations that exist at that moment.

## Values a library drives from JavaScript

`getAnimations()` misses these, and independent transforms such as `x` and `scale` on a `motion` element are among them. Multiply the transition's `duration` by `10` for the review and put it back afterwards:

```tsx
<MotionConfig transition={{ type: "spring", duration: 0.3 * 10, bounce: 0 }}>
```

`MotionConfig` reaches only children with no `transition` of their own, so multiply those in place.

A component that takes a `speed` prop and multiplies its own durations makes this a one-word change.

## A recording

Without a way to slow the page, record the screen and scrub the recording frame by frame. This is also how to study an animation somebody else built.

---

## File: reporting.md

# Reporting

The severity ladder and format for a standalone review. `better-interface` replaces both when it orchestrates.

**Severity.** `HIGH` breaks an interaction, as a keyframe toggle that cannot reverse or a drag that lands between snap points does. Two of `better-interface`'s escalation triggers land here and are `HIGH` on sight. One is motion that ignores `prefers-reduced-motion`, and the other is a state change carried by motion alone. `MEDIUM` is motion that gets in the way or visibly glitches, such as an animated high-frequency interaction, a snapping height or content that pops mid-transition. `LOW` is an isolated value that misses an exact rule or sits far from its starting point. Blur left running under the reduced-motion preference is `LOW` too.

**Format.** Group findings under the principle each violates, ordered by severity, one row per root cause listing every location it appears in:

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |

`Location` is `path/to/file:line`. `Why` names the principle and the user impact.

End with `Block` when any `HIGH` remains, `Approve` otherwise, leaving the rest in the table as work to do. Never `Approve` coverage you did not inspect. With nothing to report, state "No actionable motion findings" and report verification.

---

From Jakub Krehel's skills (https://github.com/jakubkrehel/skills). Copyright (c) 2026 Jakub Krehel, MIT licence: the full notice is in THIRD-PARTY-NOTICES.md, which comes with Branchy. Changed for Branchy: a skill here is one text, so the files it names stand below it, each under "File:" and its name.
