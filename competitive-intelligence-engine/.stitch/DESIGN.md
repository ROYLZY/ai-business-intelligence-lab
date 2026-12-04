# Design System: AI Competitive Strategy Engine (Light Executive Apple Style)

## 1. Visual Theme & Atmosphere
A crisp, Apple macOS-inspired light executive strategy workbench featuring subtle Apple frosted-glass vibrancy (`backdrop-filter: blur(20px) saturate(180%)`) over a soft luminous mist canvas. The atmosphere is calm, luminous, tactile, and razor-sharp — blending Apple HIG frosted glass materiality and SF Pro / PingFang SC typography with McKinsey light-mode executive brief clarity. Subtle translucent glass panels with crisp 1px specular top highlights float gently above a clean, airy background while charts and numeric tables stay high-contrast and effortless to read.

## 2. Color Palette & Roles
- **Alabaster Mist Canvas** (`#F2F4F8`) — Primary background canvas with whisper-soft cool ambient light patches (`#E4EEF6` and `#E6F4EE` at low opacity) behind frosted panes so glass translucency reads authentically
- **Apple Frosted Glass Surface** (`rgba(255, 255, 255, 0.76)` with `blur(20px)`) — Sticky top bar, floating side rails, segmented controls, and modal drawers, finished with a subtle `1px solid rgba(255, 255, 255, 0.9)` specular rim and `1px solid rgba(22, 27, 34, 0.08)` outer hairline
- **Pure Executive White** (`#FFFFFF`) — High-clarity inner chart well and active data cards
- **Subtle Cool Well** (`#EFF2F6`) — Table headers, segmented switch tracks, and form inputs
- **Hairline Divider** (`#E2E6EC`) — 1px structural card borders, axis lines, and table gridlines
- **Soft Inner Rule** (`#EDF0F5`) — Secondary inner row dividers and subtle quadrant gridlines
- **Apple Charcoal Ink** (`#161B22`) — Primary headings, key numeric metrics, and active titles
- **Executive Slate Muted** (`#5C6675`) — Secondary labels, axis ticks, metadata, and inactive tabs
- **Deep Pine Emerald Accent** (`#0F7A5C`) — Single primary accent (saturation < 75%) reserved for the user's own brand bubble, primary action button, active tab underline/fill, and key strategic highlights
- **Whitespace Tint** (`#E8F6F0`) — Translucent pale emerald wash clearly highlighting the "潜在差异化空间" target quadrant and opportunity price-band row
- **Rival Slate Blue** (`#4B74A8`) — Primary competitor bubbles and comparison bars (calm, institutional)
- **Rival Muted Indigo-Grey** (`#7D769E`) — Secondary competitor bubbles (desaturated, non-neon)
- **Caution Amber** (`#B26E16`) — Red-ocean price-war alerts and guardrail warnings (paired with `#FDF5E7` tint)
- **Avoid Coral Red** (`#C2483E`) — Negative gap indicators and "避开红海 / 避开竞争" verdict badges (paired with `#FCEEEB` tint)

## 3. Typography Rules
- **Display & Headings:** Apple System Font Stack (`-apple-system`, `BlinkMacSystemFont`, `"SF Pro Display"`, `"PingFang SC"`, `"Hiragino Sans GB"`, `"Helvetica Neue"`, sans-serif) — clean Apple-native rendering, tight tracking (`-0.025em`), medium-semibold hierarchy (`600`), crisp calm scale (`22px`–`28px`)
- **Body & UI Controls:** `"SF Pro Text"`, `"PingFang SC"`, `-apple-system`, sans-serif — clear `13px`–`14px` sizing, `1.55` line-height, concise Chinese executive phrasing with zero redundant subtitles
- **Data & Coordinates:** `"SF Mono"`, `ui-monospace`, `Menlo`, monospace with `font-variant-numeric: tabular-nums` — mandatory for all scores, market shares, coordinates, price bands, and SKU counts
- **Banned Fonts:** `Inter`, geometric display novelty fonts, generic serif fonts (`Times New Roman`, `Georgia`)

## 4. Component Stylings
- **Roundness:** Refined Apple-native corners (`12px` main panels, `8px` buttons and inputs, `6px` status badges)
- **Buttons:** Solid deep pine emerald (`#0F7A5C` with `#FFFFFF` text) for the single primary CTA; crisp white `#FFFFFF` with `1px solid #D5DCE4` border for secondary buttons. Subtle press feedback, zero glow
- **Cards & Panels:** Translucent Apple frosted-glass cards (`rgba(255, 255, 255, 0.78)` with `backdrop-filter: blur(20px)`), crisp `1px` specular inner rim and `0 8px 28px rgba(15, 23, 42, 0.05)` diffused ambient elevation; interactive hover lifts slightly with a clean glass shimmer
- **2D Competitive Landscape Map (Hero Visual):** Crisp light plot canvas (`#FAFBFD`) with clean quadrant axes (`产品竞争力 →` on X, `品牌溢价能力 →` on Y), pale emerald shaded zone (`#E8F6F0` with dashed `#0F7A5C` border) labeled `潜在差异化空间`, floating frosted-glass legend & hover tooltip pill, and clean **circular translucent bubbles** (size strictly proportional to market share) with crisp labels and zero overlapping text
- **Price Band Matrix:** Clean horizontal intensity bars with single-line monospace SKU counts (`6 SKU`, `8 SKU` never wrapping), subtle emerald tint on opportunity bands and amber tint on red-ocean bands
- **Dual-Lens Strategy Panel:** Segmented Apple-style pill switcher toggling **「京东平台优化」** and **「品牌战略调向」** with clear verdict badges (`差异化切入` / `正面竞争` / `避开竞争`) and concise 3-point execution cards

## 5. Layout Principles
- **Desktop Executive Grid (`max-width: 1500px`):** Compact frosted-white sticky top bar (`54px`) + clean 3-column asymmetric workspace: left control rail (`260px`), center primary strategic canvas (`1fr`), right Dual-Lens Strategy & AI Counter-Move Inspector (`350px`)
- **Responsive Strategy:** Smoothly collapses to 2 columns below `1120px` and single column below `768px` with zero horizontal overflow
- **Copy Restraint:** Zero restating subtitles, zero filler paragraphs under widgets, action-verb buttons only, disclaimers consolidated once in the footer

## 6. Motion & Interaction
- Crisp Apple-like `200ms cubic-bezier(0.22, 1, 0.36, 1)` transitions for circular bubble movement when dragging weight sliders or toggling competitor price shocks
- Clean hover highlight linking map bubbles with table rows and barrier scores

## 7. Anti-Patterns (Strictly Banned)
- No dark-mode neon colors, no purple gradients, no glowing shadows
- No emojis anywhere in UI chrome
- No `Inter` or novelty geometric fonts — strictly Apple SF Pro + PingFang SC aesthetic
- No square/rectangular bubbles on the scatter map — strictly circular proportional bubbles
- No wrapped `SKU` count labels inside table cells
- No fabricated confidential company data
