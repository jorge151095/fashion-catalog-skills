# Input photos: what to shoot and how

Every generated image copies the garment from the input photos, so their color and
detail set the ceiling for the whole set. Show this guide when a session starts and
the short reminder before each input photo.

The source of truth is `recipes/catalog/shots.json` (`inputPhotos`). To get the list
for a specific garment:

```bash
node scripts/plan.mjs inputs --features '{"closure":"zip","hasHood":true,"hasLogo":true}'
```

## Per color: 5 optimal, 3 minimum

| # | Photo | When |
| --- | --- | --- |
| 1 | Front, closed: whole garment, laid flat or on a hanger, straight on | Always (required) |
| 2 | Back: same setup, turned over | Always (required) |
| 3 | Close-up of fabric and zipper: texture fills the frame, zipper and pull sharp | Always (required) |
| 4 | Open, showing the lining | Zip or buttons. Without it, no open pose is planned: the lining is never invented. |
| 5 | Close-up of the logo | Has a logo or chest detail |
| + | Hood spread out | Has a hood |
| + | Sleeve or side detail | Has one |
| + | Feature demo (packed, detachable part off) | Packable or detachable parts |

Ask for each photo by name, one at a time, and confirm what you see in it.

## Light without daylight

- **Constant artificial light:** two LED lamps or panels of neutral white light
  (5000-5600 K) with a CRI of 90 or more, one on each side of the garment at 45
  degrees. A light box works for close-ups.
- **Never mix lights:** turn off warm bulbs and do not combine with window light.
- **Color reference:** plain white or gray background. In the first photo of each
  color, put a white sheet or a gray card next to the garment.
- **Camera:** no direct flash, no filters, no beauty or portrait mode. Lock the white
  balance if the phone allows it.
- **Quick check:** compare the color on screen with the real garment. If it does not
  match, shoot that input photo again.

**Reminder before each photo:** same lights, no window light, no filters; white or
gray card in the first photo of each color.
