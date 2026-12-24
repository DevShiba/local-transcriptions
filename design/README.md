# Local Transcription: new look (prototype)

Every screen of the app drawn as landscapes, as a working prototype with invented data. All screens were approved on 2026-12-24 and built into the app. This is the design they follow; where the two differ, the app is right.

Open `index.html` in a browser with WebGL 2, or pack everything into one file:

    python3 tools/build_single.py OUT.html

## The idea

Every recording is a place: a lake under mountains, a coast, a forest, fields or dunes, each with its own light, weather and colours. One wind and one sun drive everything in it.

| What happens | What the place does |
|---|---|
| Nothing | Clouds and their shadows pass, water moves, a flock crosses now and then |
| Playing | The voice is the wind: gusts run through grass, trees and water. The first voice blows from one side, the second from the other |
| Transcribing | Night turns into day; how light it is shows how far along it is |
| Another recording | Mist closes over the old place and opens on the new one |
| Failed | The place is lost in fog, with the reason in words |

## Screens

| Screen | Where it sits |
|---|---|
| Main: title, or the line being spoken | Words in the open sky |
| Text, with find, translation side by side and editing | A page on the right; the view moves over so the place stays in sight |
| Summaries, new summary, settings | The same page |
| Find | A gallery of the places over a dim view; typing lists what was said |
| New recording, its options, transcribing | In the sky, at night, then toward day |
| Save as a file, rename, tags, delete | Small windows over everything |

## Files

- `js/land.js` draws the land, trees, grass, water, sky and buildings. No dependencies, no image files.
- `js/lands.js` holds each recording's land, light and colours.
- `js/art.js` decides which place is shown, its hour and wind, the mist between places, the colours of words and pages, and the small pictures.
- `js/app.js` is the screen: the words in the sky, the player, the row of recordings and the moves between screens.
- `js/text.js` is the text page. `js/places.js` is every other screen.
- `js/samples.js` is made by `tools/make_samples.py` from public-domain books and invented conversations, `js/summaries.js` is invented. Nothing in them is a real recording.

## Simulated here

- There is no sound. Loudness is estimated from the words and when phrases start and end; the app has the real audio.
- A new recording always "transcribes" the same sample, in about 22 seconds. Writing a summary and translating play back fixed text.
- Files, links, saving, copying and keys do nothing outside the page, and nothing is kept after reloading.
- The places were chosen by hand. The app picks one for each recording itself.

## Rules

- Words in the sky stand at the top left; trees, clouds and peaks stay out of it.
- Small text is at least 14 px with at least 4.5 to 1 contrast against the picture as drawn; large text at least 3 to 1. Where the picture cannot give that, the line gets a soft backing in the sky's colour.
- The words appear before the heavy drawing work starts.
- With reduced motion on, the picture stands still.
- When frames come slowly, the picture is drawn at a lower resolution. When nothing plays, it draws half as often.
