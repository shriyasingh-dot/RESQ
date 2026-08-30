# RESQ Accessibility & Inclusive Design (WCAG 2.1 AA Compliance)

In disaster response and emergency coordination, accessibility is a core operational requirement. RESQ adheres strictly to **WCAG 2.1 AA standards** to remain accessible to all citizens, dispatchers, and field responders.

---

## 1. Multi-Modal Status Identification (Never Color Alone)

To prevent misinterpretation during high-stress operations or by color-blind individuals, all priorities and states use **text + shape + icon + color**:

| Priority Level | Shape Indicator | Icon | Color Code | Description |
| :--- | :--- | :--- | :--- | :--- |
| **P1 CRITICAL** | `◆` (Diamond) | `ShieldAlert` | Crimson Red (`#ef4444`) | Immediate threat to life |
| **P2 HIGH** | `●` (Filled Circle) | `AlertTriangle` | Amber Orange (`#f97316`) | Severe condition / Urgent |
| **P3 MEDIUM** | `■` (Square) | `Activity` | Yellow (`#eab308`) | Stable / Non-life threatening |
| **P4 LOW** | `○` (Empty Circle) | `HelpCircle` | Slate Gray (`#64748b`) | Minor assistance / Transport |

---

## 2. Emergency Accessibility Mode

RESQ includes a dedicated **ACCESSIBILITY MODE** switch in the top header that applies:
- **Pure High Contrast**: Pure black background (`#000000`) with high-visibility yellow borders (`#facc15`).
- **Enlarged Typography**: Scales base body text to 16px minimum with enhanced letter spacing.
- **Reduced Motion**: Disables smooth map animations, blinking glows, and UI transitions.
- **Persistent Focus Rings**: 3px solid focus indicators for keyboard-only navigation.

---

## 3. Touch Targets & Keyboard Traversal

- **Minimum Touch Targets**: All emergency buttons have a minimum footprint of **48 × 48 px** (critical action buttons exceed **56 px**).
- **One-Handed Mobile Operation**: Large thumb-friendly status buttons on the Responder Mobile screen.
- **Full Keyboard Operability**:
  - `Tab` / `Shift+Tab`: Logical traversal across form inputs and queue cards.
  - `Enter` / `Space`: Activates focused action.
  - `Escape`: Closes modals and overlays.

---

## 4. Screen Reader Compatibility

- All interactive controls have descriptive `aria-label`, `aria-pressed`, and `role` attributes.
- Live operational status changes announce politely via `aria-live="polite"`.
- Form inputs feature clear, permanently visible `<label>` elements.
