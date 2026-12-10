# Furniture correction for the alpine villa scene

Two placement errors in `alpine_villa_lookdev.blend`. Both are in the source
scene, so they are in every render made from it, including the approved
`hero.png`. Please correct them in the .blend itself.

These are node-transform errors only. No geometry, material, UV or bake work
is involved, and nothing in the web export pipeline needs to be re-run for
their sake — but any future export or render inherits them until the source
is fixed.

Measurements below are taken from `villa.glb` in glTF coordinates: Y-up,
metres, as your own export writes them.

---

## 1 — The six dining chairs face away from the table

`Dining_Table` sits at x 8.60, z −0.60. It is 1.80 m along X and 0.90 m along
Z, so its long sides face ±Z and the three-plus-three chair layout is correct.

The backrest of the chair model occupies the **local −Z** side: the centroid
of the top 28 % of its vertices is at local (0.00, −0.19), against a 0.44 ×
0.44 footprint. So the chair's back points along local −Z.

| Node | Position (x, z) | Yaw now | Back points | Table lies |
| --- | --- | --- | --- | --- |
| `Dining_Chair_0` | 8.00, +0.15 | 0° | −Z | −Z |
| `Dining_Chair_1` | 8.60, +0.15 | 0° | −Z | −Z |
| `Dining_Chair_2` | 9.20, +0.15 | 0° | −Z | −Z |
| `Dining_Chair_3` | 8.00, −1.35 | −180° | +Z | +Z |
| `Dining_Chair_4` | 8.60, −1.35 | −180° | +Z | +Z |
| `Dining_Chair_5` | 9.20, −1.35 | −180° | +Z | +Z |

In both rows the back points at the table. All six chairs are turned around:
anyone seated has their back to the table and faces outward.

**Fix:** add 180° of yaw to each of the six. Positions are already right and
must not move.

```
Dining_Chair_0, _1, _2      0°  ->  180°
Dining_Chair_3, _4, _5   -180°  ->    0°
```

In Blender's own axes this is a 180° rotation about the vertical (Blender Z,
glTF Y), applied to each chair about its own origin. Each chair's origin is
already at its own centre, so the rotation needs no counter-translation.

---

## 2 — The two terrace sofas sit 5 cm apart

| Node | Extent along X |
| --- | --- |
| `Sofa_A_Base` (yaw 0°, 2.80 m long) | 12.45 → 15.25 |
| `Sofa_B_Base` (yaw −90°, 1.90 m long, running along Z) | 15.30 → 16.20 |

The gap is 0.05 m. The two pieces are not interpenetrating, but at 5 cm they
read as one merged block rather than an L-shaped arrangement, which is how it
looks in the render.

**Fix:** move `Sofa_B_Base` and `Sofa_B_Cushions` by **+0.18 m along X**
(x 15.75 → 15.93), which opens the gap to 0.23 m. Both nodes share the same
origin and must move together.

Checked for knock-on collisions at the new position: `Coffee_Table` ends at
x 14.45, `Lounger_0_Frame` begins at x 17.00. Sofa B's new extent of
15.48 → 16.38 clears both. `Sofa_Arm` belongs to sofa A and stays.

---

## Note on the web export

The two delivered GLBs already carry both corrections — applied directly to
their node transforms, with geometry and texture bytes untouched — so the
browser build is not waiting on this. What is waiting on it is the .blend:
until the source is corrected, the next Cycles render and the next export
will bring both errors back.

If it is easier to send a fresh export than to patch the source, that is
fine; the corrections just need to be in the scene first.
