# Ground shadows

Shadows are what make a sprite stand on the ground. They are looks only: the rules know nothing about them and nothing is saved. No shadow is drawn art. The [HD stage](hd-stage.md) lays them on the ground the way the sun throws them, and at night the nearest lamp too (see [Lights and shadows](hd-stage.md#lights-and-shadows)): each model face and each card's own picture (a character's drawn without its health bar) throws one onto the ground, and each solid prop and character also gets a soft patch or oval where it meets the ground. So a walking villager's shadow walks, he darkens as his feet step into the shade of a building, and a new prop gets a shadow without any work. `src/scenes/shadows.ts` holds only the light they fall by.

```mermaid
flowchart LR
  clock["world.time.minutes<br/>and the area (isIndoors)"] --> light["lightAt(minutes, indoors)<br/>shadows.ts: lean, reach, alpha"]
  light --> begin["HdView.begin<br/>brings the sun lower: longer shadows"]
  begin --> cast["model faces and cards<br/>laid flat by the sun and the shadow lamp"]
  cast --> ground["the ground: a half-size shadow picture<br/>with contact patches and ovals, blurred"]
  ground --> things["cards: dark when their foot is in it"]
```

- **The light** is one direction for the whole screen, and outdoors it swings through the day as the sun crosses behind the scene. `lightAt(minutes, indoors)` gives it as a `Light`: `lean` (how far a shadow leans east for each pixel of height, west when negative), `reach` (how far it falls toward the viewer) and `alpha` (how strong it is). At 6 AM shadows are at their longest and lean west (`SUNRISE_LIGHT`), at 1 PM they are short and fall straight toward the viewer (`HIGH_SUN`), at 8 PM they are at their longest again and lean east (`SUNSET_LIGHT`), fading over the hour after sunset into a fainter fixed `MOONLIGHT`. Roofed areas (`isIndoors`, only the tower's two floors, listed in `ROOFED`) use the short fixed `INDOORS` light. `set time.minutes 780` in a script shows another hour.
- **What throws none.** A sprite whose shape in `assets/props/shapes.json` is `flat`, `ground` or `decal` throws none (the doormat, the tower room's rug, Tobin's cabbages, the upgrades' rune rug, door runes, spire crystal, chimney and vane, the rooms' windows), and nor do the pictures of the tower's two rooms; `liesFlat` in `scenes/shapes.ts` says which (see [Shapes and models](hd-stage.md#shapes-and-models)). The part of a model below the floor (the steps down from the tower's top floor) throws none either. A prop whose stage draws nothing throws nothing. Shots in flight and effects have no shadow; a Capling's glob keeps its own `spore-shadow` sprite.
