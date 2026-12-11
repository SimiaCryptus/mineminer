# MineMiner

**Chip through a 3D stone vault, read glowing number clues floating in mid-air, and defuse hidden mines from the inside out.**

## What is this?

MineMiner drops you in front of a solid, three-dimensional vault made of stone blocks with
hidden mines buried inside. Strike a safe block with your pickaxe and it shatters in a puff
of dust, leaving behind a glowing translucent number floating in the empty space. That
number tells you how many mines are hiding in the blocks touching that spot. Using those
clues, you figure out which blocks are safe to break and which ones hold mines to mark and
defuse — clear every safe block to win.

The vault can be a single flat layer deep for a quick warm-up, or many layers stacked into
a full 3D structure — the default vault is an 8×8×8 cube hiding 30 mines. In deeper vaults,
a single floating number can warn you about mines above you, below you, or diagonally
through a block corner — up to 26 neighboring blocks at once. Reading those clues in three
dimensions is the heart of the game.

The blocks don't even have to be cubes. From the settings panel, you can swap them for
honeycomb-style six-sided columns or faceted, diamond-like and soccer-ball-like 3D blocks,
each stacking together in its own pattern with a different number of neighbors. Every vault
shape, size, and mine count is customizable — there is no fixed level list.

## The idea in brief

Mine-hunting number puzzles endure because they're pure deduction: every clue narrows down
where danger hides. MineMiner asks what happens when you give that deduction puzzle a
physical _body_ — a floor, a ceiling, flying dust, sound, gravity, and a camera you can
spin around or walk through. The numbers never vanish once you've solved them; they stay
behind as soft glowing markers, turning a cleared vault into a readable 3D map of your own
solution that you can admire or double-check from any angle.

Marking a suspected mine also does something new here: it makes that block _safe to
strike_. A correctly marked mine gets defused instead of detonated when you hit it, while
an incorrectly marked block simply clears with a small penalty. That turns marking from a
passive sticky note into an active decision with real stakes — commit to your read of the
vault and you earn a safety net; guess wrong too often and it costs you.

## Why it's interesting

- **Simple clues, 3D twists.** Every number just counts nearby mines, so the basic rule
  takes seconds to grasp — yet the third dimension transforms how the puzzle feels.
  Clusters of floating numbers look dense and mysterious at first, then suddenly click into
  place once you start thinking in shells and layers instead of flat rows.
- **Swap the shape of the stone.** Switch from cubes to honeycomb columns or multi-faceted
  3D blocks and the same numbers describe a completely different neighborhood. You can even
  choose whether blocks that only touch along an edge or corner count as full neighbors,
  half neighbors, or not at all.
- **The vault remembers your work.** Every number you uncover stays visible as a soft
  glowing marker floating in the cavern you carved. You aren't solving a puzzle that
  disappears as you go — you're excavating a sculpture that keeps a visual record of your
  reasoning, layer by layer.
- **Two ways to look at the same puzzle.** Hover outside the vault in an orbiting "diorama"
  view to read the whole structure at once, or drop into a first-person walking view once
  you've tunneled out a pocket and inspect the clues as if you were standing inside it.
- **Chain reactions you can feel.** Breaking a block with zero nearby mines triggers a
  cascade that tunnels outward through the rock shell by shell with sound and flying dust —
  a tactile payoff for a sharp deduction.
- **No forced coin flips.** When the clues genuinely cannot tell you whether a block is a
  mine or safe, your action _decides_: mark it and the vault locks it in as a mine; strike
  it and it turns out safe. Anything already proven by the numbers stays locked in, and you
  control how many of these lucky breaks ("quantum lives") you allow — from unlimited down
  to zero for a strict no-mercy run.

## Who might enjoy this

- Anyone who enjoys logic and number-deduction puzzles and wants to see how they feel when
  lifted off a flat screen into 3D space.
- Players who like spatial thinking — picturing layers, corners, and hidden pockets inside
  a solid structure.
- Fans of tactile "diorama" worlds — compact, self-contained spaces you can spin around,
  inspect closely, and slowly carve apart.
- Casual puzzle players looking for a quick, pick-up-and-play brain teaser with satisfying
  visual and physical feedback.

## Playing a game

MineMiner runs right in your browser with no installs or accounts needed. Use mouse, touch,
or keyboard controls to strike blocks, mark suspected mines, orbit the vault, or step
inside in first-person view. Open the settings panel (gear button or `Space`) to customize
vault dimensions, block shape, mine count, lives, and visual themes — your active setup is
saved directly in the page URL, so you can bookmark or share any custom vault with a single
link.

## Have an idea? Make it real on GitHub

MineMiner is open source on [GitHub](https://github.com/Simiacryptus/mineminer). Whether
you spotted a bug, want to share feedback, have a wild idea for a new block shape or game
mode, or want to fork the repository and turn your own twist into a playable game, you're
warmly invited to jump in — opening an issue with a rough idea (no coding required) is just
as welcome as a pull request.
