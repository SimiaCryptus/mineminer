// ThemeCAD theme module for MineMiner — open in https://pcad.cognotik.com/
// or solve directly with: npm run solve:theme
export default {
  project: 'MineMiner',

  output: {
    css: 'styles/tokens.css',
    manifest: 'src/core/theme-manifest.js',
    prefix: 'color-',
    format: 'oklch',
    scope: ':root',
    switchMode: ['media', 'attribute'],
    defaultTheme: 'mainMenu',
    fallback: false,
  },

  pcad: `# MineMiner — parametric OKLab colour system (8 Canonical Core + 4 Signature themes)
space oklab
units none deg
gamut srgb

var stepL       = 0.032  locked # surface elevation step (positive on dark, negative on light)
var hoverStep   = 0.06   locked # surface3 -> surfaceHover step
var borderStep  = -0.04  locked # border -> borderMuted step (moves toward canvas)
var brandHoverL = 0.05   locked # brand -> brandHover lightness shift
var surfaceC    = 0.018  locked # shared chroma for elevated surfaces
var accentDH    = 180    locked # colour-theory hue harmony from brand (180 comp, +-150 split, +-120 triadic)
var accentC     = 0.12   locked # accent saturation
var statusL     = 0.72   locked # target lightness for semantic & accent tokens
var warningL    = 0.78   locked # target lightness for warning token
var warningC    = 0.14   locked # target chroma for warning token
var onBrandL    = 0.15   locked # target lightness for foreground on brand & accent
var textL       = 0.90   locked # target lightness for primary body text
var mutedL      = 0.68   locked # target lightness for muted captions
var borderL     = 0.48   locked # target lightness for UI borders

# ---- inputs -------------------------------------------------------------
point canvas      at #0a0c11                anchor      # body & 3D scene background / fog
point brand       at #ff9a3c                anchor      # primary action, torch light, mark flags
point warmth      at oklch(30% 0.02 265)    orientation # surface tint hue
point readingGray at oklch(70% 0.012 264)   orientation # hue family for text & borders

# ---- outputs (seeds = default dark Main Menu / Obsidian Vault) ----------
point surface1     at oklch(18.5% 0.018 265) derived    # overlay panel
point surface2     at oklch(21.8% 0.018 265) derived    # inputs, select, inline code
point surface3     at oklch(25.0% 0.018 265) derived    # buttons
point surfaceHover at oklch(31.0% 0.018 265) derived    # button hover
point text         at oklch(90% 0.008 264)   derived    # primary copy
point textMuted    at oklch(68% 0.008 264)   derived    # HUD captions, hints
point border       at oklch(48% 0.024 264)   derived    # button & input outlines, vault walls
point borderMuted  at oklch(44% 0.024 264)   derived    # panel & hint borders
point brandHover   at oklch(82% 0.13 59)     derived    # primary button hover
point onBrand      at oklch(15% 0.015 59)    derived    # label on primary button
point accent       at oklch(72% 0.12 239)    derived    # secondary colour-theory harmony accent
point onAccent     at oklch(15% 0.015 239)   derived    # foreground on accent
point link         at oklch(72% 0.13 239)    derived    # links, HUD ring, inline code
point warning      at oklch(78% 0.14 82)     derived    # caution / low lives
point danger       at oklch(68% 0.16 25)     derived    # detonation, mine ore, scar
point success      at oklch(74% 0.14 145)    derived    # vault cleared
point arcane       at oklch(72% 0.14 300)    derived    # quantum collapses (Psi)

# ---- surfaces: even lightness ramp with controlled chroma ---------------
dL canvas surface1       = stepL
dL surface1 surface2     = stepL
dL surface2 surface3     = stepL
dL surface3 surfaceHover = hoverStep
lock H warmth surface1 surface2 surface3 surfaceHover
lock C surface1 surface2 surface3 surfaceHover
C surface1 = surfaceC

# ---- reading family: tinted neutral text & borders ----------------------
lock H readingGray text textMuted border borderMuted
lock C text textMuted
C text = 0.008
lock C border borderMuted
C border = 0.024
L text = textL weight 0.2
L textMuted = mutedL weight 0.2
L border = borderL weight 0.2
contrast text canvas      >= 7
contrast textMuted canvas >= 4.5
contrast border canvas    >= 3
dL border borderMuted     = borderStep

# ---- brand, hover & foreground ------------------------------------------
lock H brand brandHover onBrand
dL brand brandHover = brandHoverL
dC brand brandHover = -0.02
C onBrand = 0.015
L onBrand = onBrandL weight 0.2
contrast onBrand brand >= 4.5
contrast brand canvas  >= 3

# ---- colour-theory secondary accent, onAccent & link --------------------
dH brand accent = accentDH
C accent = accentC
L accent = statusL weight 0.2
contrast accent canvas >= 4.5

lock H accent onAccent
C onAccent = 0.015
L onAccent = onBrandL weight 0.2
contrast onAccent accent >= 4.5

lock H accent link
C link = 0.13
L link = statusL weight 0.2
contrast link canvas >= 4.5

# ---- semantic game-state colours (gamut-safe across dark & light) -------
H warning = 82
C warning = warningC
L warning = warningL weight 0.2
contrast warning canvas >= 4.5

H danger = 25
C danger = 0.16
L danger = statusL weight 0.2
contrast danger canvas >= 4.5

H success = 145
C success = 0.14
L success = statusL weight 0.2
contrast success canvas >= 4.5

H arcane = 300
C arcane = 0.14
L arcane = statusL weight 0.2
contrast arcane canvas >= 4.5

# =========================================================================
# CANONICAL CORE — DARK THEMES
# =========================================================================

theme mainMenu {
  canvas      at #0a0c11
  brand       at #ff9a3c
  warmth      at oklch(30% 0.02 265)
  readingGray at oklch(70% 0.012 264)
  var stepL       = 0.032
  var hoverStep   = 0.06
  var borderStep  = -0.04
  var brandHoverL = 0.05
  var surfaceC    = 0.018
  var accentDH    = 180
  var statusL     = 0.72
  var warningL    = 0.78
  var warningC    = 0.14
  var onBrandL    = 0.15
  var textL       = 0.90
  var mutedL      = 0.68
  var borderL     = 0.48
}

theme hardcoreMode {
  canvas      at #030406
  brand       at oklch(86% 0.16 95)
  warmth      at oklch(24% 0.008 265)
  readingGray at oklch(92% 0.004 265)
  var stepL       = 0.04
  var hoverStep   = 0.08
  var borderStep  = -0.04
  var brandHoverL = 0.04
  var surfaceC    = 0.006
  var accentDH    = 180
  var statusL     = 0.78
  var warningL    = 0.84
  var warningC    = 0.15
  var onBrandL    = 0.12
  var textL       = 0.97
  var mutedL      = 0.78
  var borderL     = 0.58
  surface1     at oklch(15% 0.006 265)
  surface2     at oklch(19% 0.006 265)
  surface3     at oklch(23% 0.006 265)
  surfaceHover at oklch(31% 0.006 265)
  text         at oklch(97% 0.008 265)
  textMuted    at oklch(78% 0.008 265)
  border       at oklch(58% 0.024 265)
  borderMuted  at oklch(54% 0.024 265)
  brandHover   at oklch(90% 0.14 95)
  onBrand      at oklch(12% 0.015 95)
  accent       at oklch(78% 0.12 275)
  onAccent     at oklch(12% 0.015 275)
  link         at oklch(78% 0.13 275)
  warning      at oklch(84% 0.15 82)
}

theme synthwave {
  canvas      at oklch(15% 0.058 295)
  brand       at oklch(78% 0.13 185)
  warmth      at oklch(28% 0.05 295)
  readingGray at oklch(78% 0.01 292)
  var stepL       = 0.035
  var hoverStep   = 0.06
  var borderStep  = -0.04
  var brandHoverL = 0.05
  var surfaceC    = 0.048
  var accentDH    = 150
  var statusL     = 0.74
  var warningL    = 0.80
  var warningC    = 0.14
  var onBrandL    = 0.16
  var textL       = 0.92
  var mutedL      = 0.70
  var borderL     = 0.50
  surface1     at oklch(18.5% 0.048 295)
  surface2     at oklch(22% 0.048 295)
  surface3     at oklch(25.5% 0.048 295)
  surfaceHover at oklch(31.5% 0.048 295)
  text         at oklch(92% 0.008 292)
  textMuted    at oklch(70% 0.008 292)
  border       at oklch(50% 0.024 292)
  borderMuted  at oklch(46% 0.024 292)
  brandHover   at oklch(83% 0.11 185)
  onBrand      at oklch(16% 0.015 185)
  accent       at oklch(74% 0.12 335)
  onAccent     at oklch(16% 0.015 335)
  link         at oklch(74% 0.13 335)
  warning      at oklch(80% 0.14 82)
}

theme hydroZone {
  canvas      at oklch(17% 0.055 250)
  brand       at oklch(74% 0.15 35)
  warmth      at oklch(32% 0.05 250)
  readingGray at oklch(78% 0.012 246)
  var stepL       = 0.034
  var hoverStep   = 0.06
  var borderStep  = -0.04
  var brandHoverL = 0.05
  var surfaceC    = 0.048
  var accentDH    = 120
  var statusL     = 0.74
  var warningL    = 0.80
  var warningC    = 0.14
  var onBrandL    = 0.16
  var textL       = 0.92
  var mutedL      = 0.70
  var borderL     = 0.50
  surface1     at oklch(20% 0.048 250)
  surface2     at oklch(24% 0.048 250)
  surface3     at oklch(27% 0.048 250)
  surfaceHover at oklch(33% 0.048 250)
  text         at oklch(92% 0.008 246)
  textMuted    at oklch(70% 0.008 246)
  border       at oklch(50% 0.024 246)
  borderMuted  at oklch(46% 0.024 246)
  brandHover   at oklch(79% 0.13 35)
  onBrand      at oklch(16% 0.015 35)
  accent       at oklch(74% 0.12 155)
  onAccent     at oklch(16% 0.015 155)
  link         at oklch(74% 0.13 155)
  warning      at oklch(80% 0.14 82)
}

theme jungleBiome {
  canvas      at oklch(16% 0.042 155)
  brand       at oklch(78% 0.14 72)
  warmth      at oklch(30% 0.04 155)
  readingGray at oklch(78% 0.01 152)
  var stepL       = 0.034
  var hoverStep   = 0.06
  var borderStep  = -0.04
  var brandHoverL = 0.05
  var surfaceC    = 0.036
  var accentDH    = -150
  var statusL     = 0.74
  var warningL    = 0.80
  var warningC    = 0.14
  var onBrandL    = 0.16
  var textL       = 0.92
  var mutedL      = 0.70
  var borderL     = 0.50
  surface1     at oklch(19% 0.036 155)
  surface2     at oklch(23% 0.036 155)
  surface3     at oklch(26% 0.036 155)
  surfaceHover at oklch(32% 0.036 155)
  text         at oklch(92% 0.008 152)
  textMuted    at oklch(70% 0.008 152)
  border       at oklch(50% 0.024 152)
  borderMuted  at oklch(46% 0.024 152)
  brandHover   at oklch(83% 0.12 72)
  onBrand      at oklch(16% 0.015 72)
  accent       at oklch(74% 0.12 282)
  onAccent     at oklch(16% 0.015 282)
  link         at oklch(74% 0.13 282)
  warning      at oklch(80% 0.14 82)
}

# =========================================================================
# CANONICAL CORE — LIGHT THEMES
# =========================================================================

theme newGame {
  canvas      at oklch(97% 0.006 250)
  brand       at oklch(56% 0.15 52)
  warmth      at oklch(88% 0.012 250)
  readingGray at oklch(36% 0.01 250)
  var stepL       = -0.03
  var hoverStep   = -0.055
  var borderStep  = 0.04
  var brandHoverL = -0.055
  var surfaceC    = 0.012
  var accentDH    = 180
  var statusL     = 0.46
  var warningL    = 0.48
  var warningC    = 0.11
  var onBrandL    = 0.97
  var textL       = 0.24
  var mutedL      = 0.48
  var borderL     = 0.58
  surface1     at oklch(94% 0.012 250)
  surface2     at oklch(91% 0.012 250)
  surface3     at oklch(88% 0.012 250)
  surfaceHover at oklch(82% 0.012 250)
  text         at oklch(24% 0.008 250)
  textMuted    at oklch(48% 0.008 250)
  border       at oklch(58% 0.024 250)
  borderMuted  at oklch(62% 0.024 250)
  brandHover   at oklch(50% 0.13 52)
  onBrand      at oklch(97% 0.015 52)
  accent       at oklch(46% 0.12 232)
  onAccent     at oklch(97% 0.015 232)
  link         at oklch(46% 0.13 232)
  warning      at oklch(48% 0.11 82)
  danger       at oklch(46% 0.16 25)
  success      at oklch(46% 0.14 145)
  arcane       at oklch(46% 0.14 300)
}

theme questLog {
  canvas      at oklch(95% 0.028 68)
  brand       at oklch(48% 0.12 205)
  warmth      at oklch(86% 0.032 68)
  readingGray at oklch(35% 0.012 64)
  var stepL       = -0.032
  var hoverStep   = -0.055
  var borderStep  = 0.04
  var brandHoverL = -0.055
  var surfaceC    = 0.032
  var accentDH    = 155
  var statusL     = 0.45
  var warningL    = 0.47
  var warningC    = 0.11
  var onBrandL    = 0.97
  var textL       = 0.24
  var mutedL      = 0.46
  var borderL     = 0.56
  surface1     at oklch(92% 0.032 68)
  surface2     at oklch(89% 0.032 68)
  surface3     at oklch(86% 0.032 68)
  surfaceHover at oklch(80% 0.032 68)
  text         at oklch(24% 0.008 64)
  textMuted    at oklch(46% 0.008 64)
  border       at oklch(56% 0.024 64)
  borderMuted  at oklch(60% 0.024 64)
  brandHover   at oklch(42% 0.10 205)
  onBrand      at oklch(97% 0.015 205)
  accent       at oklch(45% 0.12 0)
  onAccent     at oklch(97% 0.015 0)
  link         at oklch(45% 0.13 0)
  warning      at oklch(47% 0.11 82)
  danger       at oklch(45% 0.16 25)
  success      at oklch(45% 0.14 145)
  arcane       at oklch(45% 0.14 300)
}

theme powerUp {
  canvas      at oklch(95.5% 0.026 128)
  brand       at oklch(46% 0.15 350)
  warmth      at oklch(86% 0.03 128)
  readingGray at oklch(35% 0.012 132)
  var stepL       = -0.032
  var hoverStep   = -0.055
  var borderStep  = 0.04
  var brandHoverL = -0.055
  var surfaceC    = 0.028
  var accentDH    = -120
  var statusL     = 0.45
  var warningL    = 0.47
  var warningC    = 0.11
  var onBrandL    = 0.97
  var textL       = 0.24
  var mutedL      = 0.46
  var borderL     = 0.56
  surface1     at oklch(92% 0.028 128)
  surface2     at oklch(89% 0.028 128)
  surface3     at oklch(86% 0.028 128)
  surfaceHover at oklch(80% 0.028 128)
  text         at oklch(24% 0.008 132)
  textMuted    at oklch(46% 0.008 132)
  border       at oklch(56% 0.024 132)
  borderMuted  at oklch(60% 0.024 132)
  brandHover   at oklch(40% 0.13 350)
  onBrand      at oklch(97% 0.015 350)
  accent       at oklch(45% 0.12 230)
  onAccent     at oklch(97% 0.015 230)
  link         at oklch(45% 0.13 230)
  warning      at oklch(47% 0.11 82)
  danger       at oklch(45% 0.16 25)
  success      at oklch(45% 0.14 145)
  arcane       at oklch(45% 0.14 300)
}

# =========================================================================
# TIER C SIGNATURE THEMES (DARK & LIGHT)
# =========================================================================

theme crimsonForge {
  canvas      at oklch(16% 0.048 15)
  brand       at oklch(80% 0.15 88)
  warmth      at oklch(30% 0.042 18)
  readingGray at oklch(78% 0.01 22)
  var stepL       = 0.034
  var hoverStep   = 0.06
  var borderStep  = -0.04
  var brandHoverL = 0.045
  var surfaceC    = 0.04
  var accentDH    = 155
  var statusL     = 0.74
  var warningL    = 0.80
  var warningC    = 0.14
  var onBrandL    = 0.16
  var textL       = 0.92
  var mutedL      = 0.70
  var borderL     = 0.50
  surface1     at oklch(19.5% 0.04 18)
  surface2     at oklch(23% 0.04 18)
  surface3     at oklch(26.5% 0.04 18)
  surfaceHover at oklch(32.5% 0.04 18)
  text         at oklch(92% 0.008 22)
  textMuted    at oklch(70% 0.008 22)
  border       at oklch(50% 0.024 22)
  borderMuted  at oklch(46% 0.024 22)
  brandHover   at oklch(84.5% 0.13 88)
  onBrand      at oklch(16% 0.015 88)
  accent       at oklch(74% 0.12 243)
  onAccent     at oklch(16% 0.015 243)
  link         at oklch(74% 0.13 243)
  warning      at oklch(80% 0.14 82)
}

theme amberCrt {
  canvas      at oklch(15% 0.028 68)
  brand       at oklch(80% 0.15 132)
  warmth      at oklch(28% 0.028 68)
  readingGray at oklch(78% 0.01 72)
  var stepL       = 0.034
  var hoverStep   = 0.06
  var borderStep  = -0.04
  var brandHoverL = 0.045
  var surfaceC    = 0.024
  var accentDH    = 180
  var statusL     = 0.74
  var warningL    = 0.80
  var warningC    = 0.14
  var onBrandL    = 0.16
  var textL       = 0.92
  var mutedL      = 0.70
  var borderL     = 0.50
  surface1     at oklch(18.5% 0.024 68)
  surface2     at oklch(22% 0.024 68)
  surface3     at oklch(25.5% 0.024 68)
  surfaceHover at oklch(31.5% 0.024 68)
  text         at oklch(92% 0.008 72)
  textMuted    at oklch(70% 0.008 72)
  border       at oklch(50% 0.024 72)
  borderMuted  at oklch(46% 0.024 72)
  brandHover   at oklch(84.5% 0.13 132)
  onBrand      at oklch(16% 0.015 132)
  accent       at oklch(74% 0.12 312)
  onAccent     at oklch(16% 0.015 312)
  link         at oklch(74% 0.13 312)
  warning      at oklch(80% 0.14 82)
}

theme sakura {
  canvas      at oklch(96% 0.02 14)
  brand       at oklch(48% 0.15 268)
  warmth      at oklch(88% 0.024 14)
  readingGray at oklch(35% 0.01 18)
  var stepL       = -0.03
  var hoverStep   = -0.055
  var borderStep  = 0.04
  var brandHoverL = -0.055
  var surfaceC    = 0.024
  var accentDH    = -145
  var statusL     = 0.45
  var warningL    = 0.47
  var warningC    = 0.11
  var onBrandL    = 0.97
  var textL       = 0.24
  var mutedL      = 0.46
  var borderL     = 0.56
  surface1     at oklch(93% 0.024 14)
  surface2     at oklch(90% 0.024 14)
  surface3     at oklch(87% 0.024 14)
  surfaceHover at oklch(81% 0.024 14)
  text         at oklch(24% 0.008 18)
  textMuted    at oklch(46% 0.008 18)
  border       at oklch(56% 0.024 18)
  borderMuted  at oklch(60% 0.024 18)
  brandHover   at oklch(42% 0.13 268)
  onBrand      at oklch(97% 0.015 268)
  accent       at oklch(45% 0.12 123)
  onAccent     at oklch(97% 0.015 123)
  link         at oklch(45% 0.13 123)
  warning      at oklch(47% 0.11 82)
  danger       at oklch(45% 0.16 25)
  success      at oklch(45% 0.14 145)
  arcane       at oklch(45% 0.14 300)
}

theme ochrePaper {
  canvas      at oklch(95% 0.026 88)
  brand       at oklch(50% 0.16 28)
  warmth      at oklch(86% 0.03 88)
  readingGray at oklch(35% 0.012 84)
  var stepL       = -0.032
  var hoverStep   = -0.055
  var borderStep  = 0.04
  var brandHoverL = -0.055
  var surfaceC    = 0.03
  var accentDH    = 180
  var statusL     = 0.45
  var warningL    = 0.47
  var warningC    = 0.11
  var onBrandL    = 0.97
  var textL       = 0.24
  var mutedL      = 0.46
  var borderL     = 0.56
  surface1     at oklch(92% 0.03 88)
  surface2     at oklch(89% 0.03 88)
  surface3     at oklch(86% 0.03 88)
  surfaceHover at oklch(80% 0.03 88)
  text         at oklch(24% 0.008 84)
  textMuted    at oklch(46% 0.008 84)
  border       at oklch(56% 0.024 84)
  borderMuted  at oklch(60% 0.024 84)
  brandHover   at oklch(44% 0.14 28)
  onBrand      at oklch(97% 0.015 28)
  accent       at oklch(45% 0.12 208)
  onAccent     at oklch(97% 0.015 208)
  link         at oklch(45% 0.13 208)
  warning      at oklch(47% 0.11 82)
  danger       at oklch(45% 0.16 25)
  success      at oklch(45% 0.14 145)
  arcane       at oklch(45% 0.14 300)
}

solver gauss-newton iterations 200 tolerance 1e-6`,

  preview: {
    html: `<h2>MineMiner — Palette Check</h2>
<p>Body text on <code>canvas</code>. <span class="muted">HUD captions use <code>textMuted</code>.</span> A <a href="#">link</a> and <span class="accent-tag">accent</span> highlight secondary actions.</p>
<div class="panel">
  <b>surface1</b> — overlay panel
  <div class="panel">
    <b>surface2</b> — inputs and <code>code</code>
    <div class="panel"><b>surface3</b> — buttons; three even lightness steps from canvas.</div>
  </div>
</div>
<p>
  <span class="btn">Hover me</span>
  <span class="btn primary">Dig new vault</span>
  <span class="btn active">Layer 3</span>
</p>
<p><span class="hint">LMB strike · RMB mark · T theme · Space menu</span></p>
<p><span class="collapses">Ψ 2 · ∞ left</span> · <b class="won">Vault cleared</b> · <b class="lost">Detonation</b></p>
<div class="ring"><span>07</span></div>`,
    css: `body { margin: 0; padding: 24px; font: 14px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  background: var(--color-canvas); color: var(--color-text); }
h2 { margin: 0 0 4px; font-size: 20px; font-weight: 600; }
.muted { color: var(--color-text-muted); }
a { color: var(--color-link); }
.accent-tag { display: inline-block; padding: 1px 8px; border-radius: 999px;
  background: color-mix(in oklab, var(--color-accent) 18%, transparent);
  border: 1px solid var(--color-accent); color: var(--color-accent); font-weight: 600; }
code { background: var(--color-surface-2); color: var(--color-link);
  padding: 2px 6px; border-radius: 4px; }
.panel { background: var(--color-surface-1); border: 1px solid var(--color-border-muted);
  border-radius: 12px; padding: 14px; margin: 12px 0; }
.panel .panel { background: var(--color-surface-2); }
.panel .panel .panel { background: var(--color-surface-3); }
.btn { display: inline-block; background: var(--color-surface-3); color: var(--color-text);
  border: 1px solid var(--color-border); border-radius: 8px; padding: 7px 14px; cursor: pointer; }
.btn:hover { background: var(--color-surface-hover); }
.btn.primary { background: var(--color-brand); color: var(--color-on-brand);
  border-color: transparent; font-weight: 600; }
.btn.primary:hover { background: var(--color-brand-hover); }
.btn.active { outline: 2px solid var(--color-brand); }
.hint { display: inline-block; border: 1px solid var(--color-border-muted); border-radius: 999px;
  padding: 5px 14px; color: var(--color-text-muted); font-size: .85em; }
.lost { color: var(--color-danger); }
.won { color: var(--color-success); }
.collapses { color: var(--color-arcane); letter-spacing: .05em; }
.ring { --p: 62; width: 64px; height: 64px; border-radius: 50%; padding: 5px;
  background: conic-gradient(var(--color-link) calc(var(--p) * 1%),
    color-mix(in oklab, var(--color-text) 8%, transparent) 0); }
.ring span { display: flex; width: 100%; height: 100%; border-radius: 50%; align-items: center;
  justify-content: center; font-weight: 700;
  background: color-mix(in oklab, var(--color-canvas) 90%, transparent); }`,
  },
};
