<!-- Draft, Pila V2 -->
# Button

## Description

A client-side control that triggers an action or submits a form. Import `Button` from the [library entry](../src/components/index.ts). The preview uses the implementation in [controls.tsx](../src/components/ui/controls.tsx).

## Examples

```tsx
<Button onClick={() => setDialog("booking")}>Open dialog</Button>
<Button pending={pending} onClick={save}>
  Save changes
</Button>
<Button disabled>Unavailable</Button>
```

### Example files

| Source | Coverage |
| --- | --- |
| [Actions](../src/demo/Components.tsx) | All visual variants, pending and disabled controls |
| [Dashboard](../src/demo/Dashboard.tsx) | Submit a ticket preview when a date and time are selected |
| [Feedback](../src/components/ui/feedback.tsx) | Icon buttons in dialogs and notifications |

## Variants

### variant

`primary` is the default. Use `secondary` for alternatives, `ghost` for light emphasis, `accent` for highlights on plum and `danger` for destructive actions.

## States

The control supports hover, focus, active, disabled and pending. Pending replaces the visible label with a spinner while retaining the label's space and accessible name. Disabled uses the native attribute.

## Props

Accepts native button attributes, `variant` and boolean `pending`. The type defaults to `button`.

## Usage

### When to use
Trigger an action such as opening a dialog.

### When not to use
Use an anchor for navigation to a URL.

### Rules
`rule/button-explicit-submit` Set `type="submit"` for form submission. The component defaults to a non-submitting button. See the preview form in Dashboard and test form in Components.

Don't: `<Button>Submit</Button>` as the only submission mechanism.

### Content
Use a visible verb or an accessible name for an icon-only control.

### Anti-slop
The sample save action keeps the same label while pending.

### Limits
The caller owns pending state. It must also prevent duplicate submissions from alternate form paths.

## Accessibility

The control forwards native attributes. Pending sets `aria-busy` and `aria-disabled` and blocks click callbacks. Use `aria-label` on icon buttons. See the close and dismiss controls in Feedback.

## Tokens

The [control styles](../src/styles/components.css) use `--target`, `--radius-control`, `--label`, `--focus` and the foreground and background roles in [tokens.css](../src/styles/tokens.css).

## Related

[Modal and Toast](../src/components/ui/feedback.tsx) and [preview tests](../tests/preview.mjs).
