# Rikyu Builder specification changelog

What changed in each version of `SPECIFICATION.md`, newest first. Each entry
opens with its kind:

| Kind | Meaning | Version |
| --- | --- | --- |
| `breaking` | Something a workbook shows, or a person does, comes out otherwise | Takes a new version |
| `compatible` | Something is added; no existing workbook comes out otherwise | Takes a new version |
| `editorial` | The text changes and the app does not | No new version |

`npm run check:spec-version` holds this file, `spec/version-lock.json`,
`SPECIFICATION.md`, `README.md` and the Reference to one another
(`scripts/lib/spec-version.mjs` states the rule). History from before
Rikyu Builder had a repository of its own is in Ajisai's `spec/CHANGELOG.md`,
under Presentation Profile.

## 1.0.0-beta.26

- **breaking** Sheet, touch — Draw, pressed with a finger, shows no note on how to draw. (2027-01-02)

## 1.0.0-beta.25

- **breaking** Sheet, drawing by hand — A line whose ends cross closes into the shape they go round, what runs past the crossing cut off; it stayed a line. A finger closes a line within 20 pixels of its start. (2027-01-02)
- **breaking** Sheet, touch — A finger moves only a shape chosen already; over any other it scrolls, and a tap chooses. With several chosen a tap adds or takes out. While lines are drawn a tap chooses too. (2027-01-02)
- **breaking** The app, touch — Two fingers move the page, while lines are drawn too; a pinch makes the chosen shapes larger or smaller, or, with none chosen, the page. A tap of two fingers undoes and of three redoes. (2027-01-02)
- **breaking** The app, touch — No tooltip opens under a finger, a menu opens with no item marked, and a toast on a narrow screen is one line with a button for the rest. (2027-01-02)

## 1.0.0-beta.24

- **breaking** The app, panel — The panel's front is the project list alone again. What was the paper's there is set on a back: a sheet's has Underlay and Pages, a shape's Perspective; the right-click menus offer them as before. (2027-01-02)
- **breaking** Sheet, drawing by hand — Select and Draw no longer stand over the canvas; while lines are drawn, Select alone does. (2027-01-02)

## 1.0.0-beta.23

- **breaking** Sheet, symbols — A symbol that stands on the ground, copied or cut without its shape and pasted on the sheet where that shape still is, stays in it, as a duplicate does: where it stood if that is clear, else beside it. It was laid on the sheet outside and stood no more. (2027-01-02)

## 1.0.0-beta.22

- **breaking** Sheet, symbols — A symbol that stands on the ground, duplicated without its shape, stays in it: its copy stands beside it, as large as it is there, where it was laid on the sheet outside and stood no more. (2027-01-02)

## 1.0.0-beta.21

- **breaking** Sheet, drawing by hand — Select and Draw, one of them always pressed, replace Draw a line and the Pen: Draw draws line after line, and Select goes back to the start from anything, letting go of a line under way and of what is chosen. Straight lines has no button; `Shift` alone holds a line straight. (2027-01-02)
- **breaking** The app, panel — The panel's two faces are the paper (the projects, what the sheets are set to and what helps the hand, as Perspective does) in front and the brush (what acts on shapes and lines) behind, in place of Projects and Tools. Menu language is in the panel's heading. In the Japanese menus Outline is 角の数 and the kind Drawing is 式で描く絵. (2027-01-02)
- **breaking** Menus — Duplicate is no longer a menu item or a button, as Copy and Paste do the same; `Ctrl+D` still does it in one step. The panel has one button, Symbol, for registering a symbol and placing one. (2027-01-02)

## 1.0.0-beta.20

- **breaking** The app, modes — The ops mode and Present are one: the ops mode shows the sheets alone on the screen, as Present did, and Present is no more. It is not kept with the workbook, which always opens in the dev mode, one saved in the ops mode too. (2027-01-02)

## 1.0.0-beta.19

- **compatible** Sheet, symbols — With 9 symbols or more, Place a symbol's list has a field that leaves those whose names hold what is typed, Enter placing the only one left, and shows them beside each other where there is room. (2027-01-02)

## 1.0.0-beta.18

- **compatible** The app, sheets — Screen size, beside Present on, presents a sheet on large screens or small ones alone, small being 600 pixels or less on the shorter side; so one workbook holds the pages for a computer and for a phone held either way. (2027-01-02)

## 1.0.0-beta.17

- **breaking** Sheet, lines — The line colour, width and style and the fill chosen while the Pen is on are what it draws with next, until it is turned off; each line began again from a new one's. (2027-01-02)

## 1.0.0-beta.16

- **compatible** Sheet, symbols — Stands on the ground, on a symbol placed in a shape with vanishing points, makes it as large as its foot is far from the horizon, as it is moved or the horizon is, and draws the further off behind. (2027-01-02)
- **compatible** Sheet, drawings — `eye` sees what stands on a level ground: a symbol drawn by `use` at `[ x y z ]` is drawn where the eye sees it and as large; `perspective: TRUE` takes how it looks from the vanishing points the drawing is in. (2027-01-02)

## 1.0.0-beta.15

- **compatible** Sheet, drawings — A symbol drawn by `use` may be told how wide it is, by `across`, its height following from its proportions; given `size` too, it is as large as fits in both. (2027-01-02)

## 1.0.0-beta.14

- **breaking** Sheet, making and joining — New line and New shape (1, 3 and 4 corners) are gone: shapes are made and joined by lines drawn by hand. Lines between shapes in existing workbooks open and follow their shapes as they did; none is made any more. (2027-01-02)
- **breaking** Sheet, free lines — An end drawn, or dropped, within 10 pixels of a shape's outline is held by it and follows it, moved, stretched or turned; further off it stays free. A line between two shapes is copied, cut and deleted with both. Lines already drawn are held by none until they are moved. (2027-01-02)
- **compatible** Sheet, free lines — Smoothing smooths a line, its ends staying where they are, until it is straight. (2027-01-02)

## 1.0.0-beta.13

- **compatible** Sheet, perspective — The lines to the vanishing points are very faint and of one strength, in the shape and out of it, and the chosen shape's run on to the point. While its perspective is shown, the other shapes blur, as those not connected with a chosen shape do; also while a line is drawn by it. On screen only. (2027-01-02)

## 1.0.0-beta.12

- **compatible** Sheet, shape menu — Perspective gives a shape one to three vanishing points, which may lie far off the sheet, or two edge lines that meet in one, and lines to draw by. They go with the frame they are drawn in and share its horizon; on screen only. (2027-01-02)
- **compatible** Sheet, layers — Show shapes and Show perspective, offered beside Show grid once a shape has a perspective. (2027-01-02)

## 1.0.0-beta.11

- **breaking** Sheet, shape menu — Smoothing takes the place of Corners: a slider, or 8, 16, 32 and 64 pixels, makes any outline smoother and simpler until it is a circle, and can always be taken back. Rounded corners read as smoothed by the same radius, within about a pixel of the arcs they were; an outline drawn by hand, whose rounding left most of it as it was, is smoothed all round. (2027-01-02)
- **breaking** Sheet, shape menu — Cut from the back one stands alone in place of Join shapes: Union, Overlap only and Leave out the overlaps are gone, as such forms are drawn. Shapes already joined stay as they are. (2027-01-02)
- **breaking** Sheet, lines — A stylus draws on the page and on shapes, in the dev mode, where it moved shapes and the page; a tap with it chooses. (2027-01-02)
- **compatible** Sheet, lines — The Pen, a button over the canvas, draws line after line until it is turned off. Shift, or Straight lines beside the pen, holds a line level, upright or at 45 degrees. (2027-01-02)

## 1.0.0-beta.10

- **compatible** Sheet, symbols — Register as symbol… keeps shapes and lines drawn once as a symbol of the workbook, placed by Place a symbol in many places, each of its own size, angle and flip, and all changed by changing the original. A drawing draws one by `use`, with `at`, `size`, `turn` and `flip`. (2027-01-01)

## 1.0.0-beta.9

- **compatible** Sheet, Style — Fill takes a pattern as well as a colour: dots, parallel lines, dots from one density to another, focus lines and speed lines. So do the `fill` of a drawing's rect, oval and path, and an effect on Fill. (2027-01-02)

## 1.0.0-beta.8

- **breaking** The app, sheets — The sheets lie one opening under another, and a turn goes to the opening below or above: two sheets standing high that face each other side by side, any other alone. Sheets standing high ran across, and a turn between them stopped halfway; sheets lying wide were shown with nothing round them, and now show the one above and the one below, pale. (2027-01-01)
- **breaking** The app, sheets — Bind on the right puts the first of two facing sheets at the right, and is offered only where two face each other. It ran all the sheets from right to left. (2027-01-01)
- **breaking** The app, sheets — Sheets face each other counting those presented on a screen lying wide, as Present pairs them. Every sheet standing high was counted while they were worked on. (2027-01-01)
- **compatible** The app, modes — In the ops mode and while presenting, a swipe up or down and the wheel turn the sheets, once the page can go no further; while presenting, so do the up and down arrows, Space and Shift+Space. (2027-01-01)

## 1.0.0-beta.7

- **compatible** Sheet, lines — Draw a line draws by hand, in one stroke or point by point. Closed back at its start it is a shape of that outline; left open it is a free line, on no shape, kept, moved, stretched, turned, grouped and copied by itself. (2027-01-01)

## 1.0.0-beta.6

- **compatible** The app, sheets — Present on, on a sheet's back, chooses the screens Present shows it on: any, one lying wide, one standing high, or none. (2027-01-01)

## 1.0.0-beta.5

- **compatible** The app, modes — Present shows the sheets alone on the screen: those lying wide as slides, those standing high as a book opens, the shapes used as in the ops mode. (2027-01-01)

## 1.0.0-beta.4

- **breaking** The app, sheets — Between two sheets next to each other that both stand high, a turn stops halfway, the joint of the two in the middle with both whole in sight. Each turn went to the next sheet. To or from a sheet lying wide, and on a phone, it still does. (2027-01-01)
- **compatible** The app, sheets — Sheets standing high are drawn beside each other, the one before and the one after beside the one worked on, and a press on one works on it. (2027-01-01)
- **compatible** The app, sheets — Bind on the right, in the empty canvas's menu while two sheets lie side by side, runs the sheets from right to left. (2027-01-01)

## 1.0.0-beta.3

- **breaking** Where projects are kept — What cannot be read is never saved over. A kept workbook of a newer form, or of which no sheet can be read, was shown blank, and the next change was saved over it; a desktop file cut short, or of a newer app, was taken for no projects, and the next save replaced it with one. Each is now left as it is and told of. (2027-01-01)
- **breaking** Where projects are kept — Another project is not shown while the shown one's last changes cannot be saved. They were dropped. (2027-01-01)
- **compatible** Where projects are kept — The desktop app keeps a second copy of its file, and a save that fails is tried again by itself. (2027-01-01)

## 1.0.0-beta.2

- **breaking** Dates and times — A day more than 2^53 - 1 days from 1970-01-01 has no name, and is shown as the Record it is (`{ date: … }`). It was given a name worked out from a rounded count of days. (2027-01-01)

## 1.0.0-beta.1

- **breaking** Sheet, Order — Bring forward and Send backward keep the order of the shapes chosen together among themselves. With `b` and `c` chosen, overlapping, and `b` alone overlapping `d`, in the order `b c d` from the back, Bring forward gave `c d b`, putting `b` over `c`; it gives `d b c`. (2027-01-01)
- **editorial** The specification has a version of its own, from here on. (2027-01-01)
