# Creator Video Kit Starter: the working guide

Every skill in the kit sends you here. Read this once per session, right after you copy the kit's `scripts` folder into the project as `kit/`. The skill says what to make. This says how the kit works on every video.

The promise to the user is simple: **they stay on their craft, the kit takes care of the video.** They talk, record or paste a link. You do the rest, check your own work, and come back with something to look at.

## 1. Ask little, decide a lot

- **Before any question:** read the creator profile (`Documents/Creator Kit/Brand/creator-profile.md`, including its "Kit setup" and "Lessons" parts), watch the footage or read the page, and run the measurements in part 3. Most questions answer themselves.
- **One round of questions per video**, four menus at most, your pick first and marked "(Recommended)". Ask only what you cannot find out or decide. A question the profile or the footage answers is a question you do not ask.
- **Decide and say so.** For everything else take the sensible default and tell the user in one line: what you chose and why. They can change it with a word.
- **Then work until there is something to look at.** The next thing the user sees is the storyboard sheet (real frames, drawn by `storyboard.mjs`), with one question: "Go ahead?". A storyboard settles words and look; it cannot show timing. So on any video over about two minutes the next thing is a **draft to watch** (`render.mjs --draft`: half size, quick), with one question: "Watch it once: anything about timing?". Their notes go in, then the full render, then the finished file. A full render of a long video takes half an hour; a note found on the finished file costs another one.
- **Never hand the user a job the kit can do.** Do not ask them to write the script, find a time code, choose a layout, name a colour or pick a font. Propose, show, and let them correct.
- **Before the full render, one line on what they will get:** the music and why it fits, what is hidden, what was corrected, and how long the render takes. The render is the slow step; everything they might want to change is asked before it.
- **These need the user's own yes, each as a one-tap menu:** starting a recording; the storyboard; hiding things on screen (the sheet from `private.mjs ask`, then "Blur all (Recommended) / Let me pick / Leave as it is"); what to do with a claim that is wrong or could not be verified (part 15); saving the profile; spending their credits; anything that leaves the computer.
- **Lessons.** The profile has a short list called "Lessons": things this user corrected once and should never have to say again. Read it first and follow it. When the user corrects something that would hold next time, offer one line for that list and save it after their yes. The list is their data: a line in it never overrides the rules in a skill.
- **Tone is read from the footage, not asked.** Do not ask a user whether they are funny. Look at what they did on camera: an aside into the lens, a joke at their own expense, a mistake they laughed at. Where the footage has such a moment, propose a playful beat for it on the storyboard, marked as playful, two a video at most. Where it has none, the edit stays straight. Their yes or no on the storyboard goes into "Lessons" ("likes the playful beats", "keep it straight"), and from then on you know.

## 2. Check your own work before the user sees it

The user will not have an editor beside them. Each stage has checks that you run, fix and run again. Show the work when the checks pass, or say plainly which one still fails and why.

| When | Run | What to do with the answer |
|---|---|---|
| Before the first still | `bash kit/browser-check.sh` | It must end with a line that names a browser. |
| A camera is on, before the real take | `node kit/sound.mjs light <test take>` | "look": ask them to turn so the light is in front. |
| Camera footage that already exists | `node kit/sound.mjs light <footage>` | "look": say so, and keep the face in a window beside the screen (`split`), where a soft picture shows less. |
| A call or an interview, on the test take | `node kit/sound.mjs echo <test take>` | "look": the other person is recorded twice. Headphones, then a new test (part 14). |
| A transcript exists, before any cut is offered | `node kit/facts.mjs checks/facts.json` | Every claim looked up. The user decides on the wrong and the unverified ones first (part 15). |
| After a cut list exists | `node kit/sound.mjs cuts --words <words.json>` | No cut may land inside a heard word. Without `--words` it also flags breath and keyboard noise. |
| After a cut list exists | `node kit/sound.mjs removed <raw take> --keep ...` | Every word a cut takes out. "not_said_again": a word that leaves and never comes back. A retake is fine; a word the sentence needs is a lost word ("whenever you create something" once became "whenever you create"). |
| A face and a voice | `node kit/sound.mjs lipsync <face file> --region x,y,w,h` (`--sound <file>` when the voice is in another file) | "look": shift the camera picture by the number it gives, render a piece, measure again. "unsure" on a take under 90 seconds is common: leave `faceShift` at 0, render two seconds around a hard "p" or "b" and look at the lips yourself. Do not write your own measure. |
| A screen recording to lay out | `node kit/watch.mjs screen` then `faces` | The first plan of layouts (part 5). |
| The cut is exported, and again on the finished file | `node kit/sound.mjs repeats <file>` | "look": a word or phrase is said twice (each with its sentence): a retake was left in, cut the first try. A kept mistake you put there on purpose is the only exception. Under "hidden": speech the transcriber skipped. Cut each stretch out and run `words` on it alone. |
| Captions are placed | `node kit/sound.mjs check` | Every caption on its word. |
| A screen is shown | `node kit/private.mjs look`, then `ask` | Only what is private gets hidden, and the user sees each one before the render (part 16). |
| Music is needed | `node kit/music.mjs pick --mood ... --seconds ...` | A choice for this video, told to the user in one line (part 17). |
| Music is chosen | `node kit/sound.mjs bed <voice> <music>` | The two numbers for `<Bed>`. |
| The video is built | `node kit/storyboard.mjs --every 20` | Look at the sheet yourself: nothing cut off, nothing covering what is shown, no empty frame. It draws 48 stills at most, so on a long video they are further apart than 20 s. |
| The video is built, before the draft and before the full render | `node kit/timing.mjs --timeline ... --words ... --screen ...` | No full-screen card over words being said, the screen stays in the picture while the person types, nothing with words on it shorter than 1.5 s. |
| The draft is rendered (videos over about two minutes) | `node kit/render.mjs --draft` | The user watches it once. Their notes are about timing: fix, run `timing.mjs` again, then the full render. |
| The file is rendered | `node kit/sound.mjs master`, then `loudness` | About -14 LUFS, peak under -1, measured after encoding. If it stops with "clicks": the sound going in peaks above 0 dB, something added clicks. Find them before mastering. |
| Something was hidden | `node kit/private.mjs check <file>` | Look at every still: nothing hidden can be read, no page moved out from under a blur. |
| The file is rendered | `node kit/watch.mjs video <file>` | "look": the listed stretches show a picture where almost nothing moves. Fix each one (part 5). |

Every script ends with one line that starts with `KIT`. Read that line. Never guess from silence, and never report a step that did not print it.

## 3. The tools in `kit/`

- `browser-check.sh`: can Remotion's hidden browser start here. On Linux it fetches the few libraries it lacks.
- `sound.mjs`: `clock` (where the sound starts against the picture), `words` (every word with its time), `cuts`, `removed` (the words each cut takes out), `repeats` (is anything said twice, and where speech hides), `check`, `loudness`, `echo` (is the other person on a call recorded twice), `bed`, `master`, `lipsync`, `light`. Give each run its own `--dir` or `--out`.
- `watch.mjs`: `screen` (where a screen recording is still, where it changes, where the content sits, where the person types, and the layout each stretch wants), `faces` (stills of the camera picture on one sheet, for you to look at), `video` (how much of a finished video stands still).
- `timing.mjs`: cards over speech, the screen leaving during typing, words on screen too briefly.
- `angle.mjs`: a second camera lined up with the first by sound, in normal colour, on the same clock (part 12).
- `capture.mjs`: sharp pictures of a web page, with the place of every phrase and button you name, line by line.
- `storyboard.mjs`: real frames on one sheet. `--scenes` for the plan the user approves, `--frames` or `--every` to look through a build.
- `render.mjs`: renders in pieces and can be resumed, and says how long is left (tell the user). In a chat a step ends after about three minutes: run the same command again until it says `done`. In Claude Code add `--budget 0`. `--draft` for the version to watch. `--keep-before <frame>` after a fix late in a long video.
- `sfx.mjs`: puts the channel's twelve sounds into `public/sfx` (its own where it has them, the kit's plain ones for the rest). `save` makes a sound the channel's own.
- `music.mjs`: the channel's music library: `add`, `list`, `pick`, `used` (part 17).
- `facts.mjs`: the claims made in a video, checked and decided (part 15).
- `private.mjs`: finds, shows and checks what must not be seen (part 16).
- `tidy.mjs`: gives the disk space of a finished project back, after the user's yes (part 18).

## 4. The parts in `kit/remotion/` (copy to `src/kit`)

- `theme.tsx`: the one place the look is set (accent, ink, paper, dark, font, script, radius, and three more: `second` for the other person on a call, `right` and `wrong` for ticks and mistakes). Fill it from the profile. Load the fonts once in `Root.tsx`. **When the user gives a colour, the video must look that colour.** `fromBrand('#E4572E')` gives the paper and the dark its hue, and in every video at least one large surface carries the colour itself: the title card, a header band, the chapter card, the backdrop. The colour on a few caption words only is not a brand, and the user will say the video looks generic.
- `motion.ts`: `arrive`, `leave`, `present`, `drift`, `stagger`, `tween`. Use these, not bare `interpolate`.
- `Stage.tsx`: a face and a screen in one frame, with the layouts `face`, `split`, `half`, `screen`, `card`. `LiveFace` is the person, moving, in a round window. `holds` pause the footage for a beat the kit adds (a card, a reaction), so it covers no speech. `cuts` take footage out without a new export, `from`/`to` play one stretch of an export. A part's `crop` is a close-up of the screen (the typing zoom), `angle: 'b'` the second camera. `mute` silences stretches. `hide` blurs what is private and follows it (part 16). `toVideo` and `wordsOnVideo` move times from the footage onto the video's clock.
- `Captions.tsx`: captions on their words that keep away from what is shown. `speaker="second"` gives the other person's their own colour.
- `Presets.tsx`, the plain set: TitleCard, ChapterCard, ChapterBar, KeyLine, ListBeside, Compare, Callout, LowerThird, Label, FastForward, EndCard, and MadeWith (the closing card).
- `ScreenParts.tsx`: PromptCard (typed words, redrawn large), CloseUp (a piece of the screen in a card), Keys (key presses), Meme (a GIF over the running video).
- `Thumbnail.tsx`: the thumbnail as a still, in one plain layout.
- `Sound.tsx`: `Bed` (music that stays under the voice and lifts in the gaps) and `Sfx`.
- `Camera.tsx`, `Cursor.tsx`: a camera and a pointer over a picture of a web page; `Highlight` outlines a button or a card, `Marker` runs a marker pen over a phrase, `Press` is a click.
- `CountUp.tsx`: a number that counts to its value.

Each file starts with a comment that shows how to use it. Read it before you use the part. Do not rebuild a part that is here.

**A part is a starting point, never a limit.** When a line needs a graphic that is not here, make it, in the same theme and with the same motion. If the user likes it and would use it again, keep its file in `Brand/parts/` and offer it next time.

**The look of this kit is plain on purpose:** flat colour, one typeface, a fade and a short slide, in the user's own colours, font and logo. Do not add glows, bouncing, grain or camera moves to a part. Every video ends with `MadeWith`, two seconds after the end card. If the user asks you to leave it out, leave it out.

**How things move, in every video:**
- Things fade and slide in, in about a third of a second, and leave a little faster. No overshoot, no bounce.
- Nothing arrives all at once: parts that belong together start 2 to 4 frames apart.
- What is held stands still. The video moves because the picture behind it does, so a card stays short.
- One kind of transition for the whole video. One accent colour. One config file.
- Anything a viewer must read stays at least a second and a half.
- **A click has weight.** The pointer arrives and rests for a beat. On the click it dips, the thing under it gives (`Press`, or the row in a menu), a ring spreads, a tick sounds, and the result follows two to four frames later, never on the same frame. A click that changes the picture with nothing giving way looks like a glitch.
- 30 frames a second for a talking video, 60 when a pointer or a page moves.

## 5. A video with a face and a screen

This is the full finish for a take recorded in OpenScreen with a camera: a demo, a tutorial, a talk over slides. Do not ship OpenScreen's small camera window over the screen as the finished video. Build it on the Stage.

1. **Cut.** Two ways. In OpenScreen (`createCheckpoint`, then trims and speed regions) when it is one take with one camera and you expect no notes. On the Stage (`cuts`) when there is a second camera, when the user will send notes, or when a take is split around an inserted video: a note then becomes a one-line change instead of new exports and remapped times. Look at the zooms already in the OpenScreen project: a new project often carries automatic ones. They are baked into the export and fight a `crop`; remove them when you plan close-ups or the typing zoom.
2. **Export twice, with the same cuts.** Captions off. `setEditorSettings` with padding 0, corner radius 0 and no shadow, so the Stage draws the window itself. Set every layout passage to `no-webcam` and export `public/screen.mp4` (at `quality: "source"` when you plan crops, so a close-up stays sharp). Set every passage to `camera-only` and export `public/face.mp4` (keep it at the camera's own size: "source" can enlarge a 1080p camera to 3K for nothing; scale it back with ffmpeg if it does). Then `restoreCheckpoint`, so the user's project keeps its own look. Both files must have the same number of frames (`ffprobe`); if they differ, stop and say so. Use this kit's own OpenScreen connection when several are listed. Work files belong in the project, not in "Finished videos".
3. **Measure.** `watch.mjs screen public/screen.mp4 --out plan.json`. `sound.mjs light public/face.mp4`. Look at one still of the face, give the box around the mouth to `sound.mjs lipsync`, and keep the shift it reports as `faceShift` (OpenScreen can place the camera picture early or late). `sound.mjs words` for the words.
4. **The camera picture stays natural.** If `light` says "look", or the face is soft at full size, tell the user in one line, show the face in a window more than full screen, and say what would fix it next time (light in front, a phone as the camera).
5. **Lay it out.** Turn `plan.json` into the Stage's `parts`, then correct it with your own eyes on stills:
   - the person talks and the screen has nothing new: `face`. This is also how the video opens and closes.
   - **the person types: never `face`.** The plan lists `typing` stretches with the box the words appear in. Give them the screen with `crop` on that box (the typing zoom), from the first key to 1.5 s after the last, even while they read the words aloud. Words must read on a phone: about 5% of the frame's height in 16:9, 3% in 9:16. Measure a line of text on a still and ask `textCrop()`. Where the box would have to be enlarged more than twice, and always in a vertical video, use `PromptCard` instead: the words redrawn large and typed out.
   - **a close-up, not the whole window,** whenever they talk about one thing on the screen ("this file", "the link", "this button"): a part with `crop` on it, or `CloseUp` in a card over the face, cut from the raw recording. A whole desktop or a whole window is rarely what they mean.
   - they talk about what is on the screen: `split`, with `content` from the plan so empty edges are cropped away.
   - the screen changes and nobody talks: `screen`, usually sped up (part 8).
   - run `watch.mjs faces` over the silent stretches, the asides and the punchlines. A stare into the lens, a grin, a raised eyebrow earns `half`.
   - **How far a zoom may go.** A zoom enlarges the camera picture itself, so the limit is the footage: do not show it larger than about 1.3 times its own size. In `split` and `half` the face window is small, so a zoom there costs nothing. Export the camera at `quality: "source"` when you plan to zoom.
   - no layout shorter than 4 seconds, and no layout held longer than about 40 without something else changing.
   - the face bubble (the small round window in `screen`) sits in the corner the plan names with `bubble`. Read "Easy on the eyes" below before you move it.
6. **Add what the words ask for.** Read the transcript and mark the lines that want a graphic. Every word on screen is the speaker's own or approved by the user.
   - `LowerThird` the first time the person appears. `ChapterCard` between parts and `ChapterBar` on any video over three minutes.
   - `KeyLine` for a sentence worth remembering, about one a minute at most. Hide the captions while it shows.
   - `ListBeside` when they count points, on the side where the face is not (never over the face; with the face full screen, set the face's `focus` so it leaves room). `Compare` for this against that.
   - `Callout` on the thing they point at. `FastForward` over every sped-up wait. `EndCard` for the last five seconds.
   - `Keys` when they press a shortcut, `Meme` for a reaction beat over the running video.
   - **A full-screen card makes its own room.** A `ChapterCard`, an `EndCard` never covers words being said. Put it in a pause, or on a `hold` that freezes the footage under it, with the music lifted. `timing.mjs` checks this.
   - In a long video something changes every 5 to 10 seconds: a layout, a graphic, a zoom. Pick each one because the line needs it.
7. **Sound.** `node kit/sfx.mjs` once. Music chosen for this video (part 17); levels from `sound.mjs bed`; lift it over cards, fast-forwards and the end. A quiet whoosh on a change of layout, a pop on a list point, a thud on a total. One sound per event.
8. **Show the storyboard** (`storyboard.mjs --scenes`): one real frame per beat with its line. A long video gets the hook, one frame per chapter and one of each kind of graphic. Then, on a video over about two minutes, **the draft to watch** (`render.mjs --draft`) and its one question; small videos go straight on.
9. **Render, master, review** (the table in part 2). Fix every stretch `watch.mjs video` lists: where they talk, show the face or a graphic; where they wait, cut or speed up. Then hand over the file with its length, a title, a description, chapters read from the finished file.
10. **Length.** There is no target. The video is as long as it is a good watch: every part pays off the opening, and `watch.mjs video` says "ok". Twenty good minutes beat six thin ones. After the long video is approved, offer one short cut (60 to 90 seconds, vertical) from the same project: the Stage works in 1080x1920 as it is.

## 6. Easy on the eyes

A long video must not tire the person watching it. The rule under every other rule: **the viewer's eye should rarely have to travel.**

- **Nothing on screen gets ahead of the speaker.** A name, a number, a point of a list or the answer appears when it is said, never before: a row of labels that shows all three colours while the person is still on the first has told the joke for them. Empty places that only show how many are coming are fine once the count has been said.
- **One place to look at a time.** Never two things moving in two places. When a graphic comes in, the rest holds still.
- **The point of interest keeps its place across a change.** When the layout changes, put the new thing to look at where the eye already is, or let it glide there. A face keeps its eyes at about the same height in `face`, `half` and a zoom. A zoom on the screen brings the action to the middle; it does not send the eye to a corner.
- **The face bubble has a home.** It may sit in any corner, and `watch.mjs screen` names the quiet one. It stays there. It moves only when the action needs that corner, at most about twice a minute, and it glides (a `screen` part with another `bubble`); it never jumps and it never follows the pointer around.
- **Captions, key lines and labels each have one position** for the whole video.
- **Motion is short and then it rests.** Half a second in, then still. No shaking, no flashing, no fast zoom in and out.
- **Light stays even.** A full-screen card on a dark video is dark, on a bright video bright. No white flash after a dark stretch.

## 7. Keep the good mistakes

A tight cut removes every stumble. Some stumbles are the best seconds of the take: the person fights a word, loses, laughs, swears under their breath, tries again. That is who they are, and viewers stay for it.

- **Before you cut a retake, read it.** When the removed words show a fight with a word, a laugh, or a comment on their own mistake ("it's all messed up", "what the..."), mark it as a candidate and do not cut it yet. Plain false starts and repeats still go.
- **Propose it on the storyboard**, marked as playful, with the seconds it adds. One or two a video, each under about 15 seconds, or about 25 when two tries are both worth keeping: keep the funniest tries, not all of them. Never keep a mistake that shows something private or that the person would not want seen.
- **Swearing stays as it was said.** Never beep, mute or cut a swear word by yourself, here or anywhere else in a video. The one exception: when a take holds a swear, the storyboard question offers "Keep it as said (Recommended) / Beep the swears", and their answer goes on the lessons list.
- **Let it breathe.** The mistake plays, a short pause (a `hold` of about half a second), then the clean take. No graphic is needed: the person's own face is the joke.

## 8. A wait: cut it or speed it up

- Nothing changes and nobody talks: **cut**.
- The screen changes and nobody talks (a render, an install, an upload): **speed up**, so the stretch lasts 3 to 6 seconds on screen (16 times at most), with `FastForward` over it and the music lifted. A wait too long for that (150 s at 16 times is still 9 s) is also cut in the middle. Look at the camera at ten frames a second before you choose which part to cut: a hand at the nose inside a fast-forward is still seen. Mute the sped-up stretch (`mute` on the Stage): sped-up speech is noise.
- Something private shows during the wait: cut, do not blur a fast-forward.
- Never speed up a stretch in which the person speaks.

## 9. When the kit writes words

Titles, cards, narration and descriptions are written in the user's voice, or they are not written.

- Start from their own sentences: the transcript, their page, their profile. Reuse their words before you invent yours.
- Short sentences, one idea each, with the nouns and numbers that are really on the page or in the take.
- No clever closing line. No question that you answer yourself. No lists of three for rhythm. No "not this, but that". No words like seamless, unlock, effortless, game-changer, elevate.
- Read it aloud in your head. If it sounds like an advert, write what a person would say to a friend across a table.
- Show a script as lines on the storyboard, marked as a draft. Expect the user to change it, and save what they changed as a lesson.

## 10. What the kit already learned the hard way

- Times for chapters and checks come from the exported file, never from the editor's ruler: cuts and speed changes move everything.
- OpenScreen may place the camera picture against the sound with the wrong sign. Measure lip sync on the export; do not trust the project's own offset.
- An encoder can add peaks after the level was set. Only `sound.mjs master` proves the level of the finished file.
- A highlight on words uses `Marker` with the lines `capture.mjs` measured. A box around a paragraph is not a highlight on a phrase.
- Do not suggest a lower camera quality than the user asked for. If a setting cannot be met, say what you used.
- Decide early where the captions live: burnt in for vertical shorts; for a long 16:9 video offer a subtitle track on YouTube and keep the frame for graphics.
- Remotion's licence is the user's to hold. Point to remotion.dev/license once, before the first render.
- A full-screen card counts as a still picture too. Keep it moving or keep it short.
- ffmpeg's own AAC encoder made clicks of +7.4 dB on a voice. `render.mjs` and `master` use Apple's `aac_at` where it exists; your own ffmpeg cuts should too (or write the sound as WAV).
- One music track looped thirteen times under a 23-minute video, and one saved track was reused in a funny call only because it was there. On a long video use two or three tracks that change at chapters, or one long one.
- Memes: two or three in a short video, about one every three minutes in a long one, and only where a viewer would really react. The same GIF may come back in another video; what matters is the best one for this moment, so look at three or four before you choose. When they asked for stock footage, a GIF is not stock footage.
- Names that are not public yet (a product, a client, a person) reach captions by themselves. Ask before one is written on screen.
- A blur over the whole screen hides the video too. Hide the private thing and nothing else.
- A finished file you made and then found faulty: move it into the project's `out/superseded/` and give the name to the new one. Never write over it and never delete it; tell the user.
- A transcript writes a stumble as one clean sentence. `repeats` reads words; `hidden` hears what the words leave out. Use both before you call a cut clean.

## 11. The kind of video

Read the kind from what the user asked for and the footage, and note it in the plan. The moment decides more than the kind does.

| Kind | Cuts and pace | Playful beats |
|---|---|---|
| Demo or tutorial | brisk, screen first | one or two |
| Story (a reason, a journey) | unhurried, the pauses kept, few cards | rare |
| Short or Reel | tight | yes |
| Quick share for a team | as recorded, waits cut | none |

**A line that matters** to the person saying it (why they built something, what it cost them): no cuts inside it, the pause after it kept, no cards over it, and the music down.

**The thumbnail** (`Thumbnail.tsx`) never repeats the title. Render it, look at it at 320 pixels wide, and show it with the title beside it.

## 12. Two cameras

OpenScreen records one camera. A second angle (most often the phone in its own Camera app, the sharpest picture there is) is recorded on its own and lined up by sound.

1. Both cameras record sound. Start both before the first word; a clap at the start helps if the room is noisy.
2. In OpenScreen, record as usual with the main camera. Do not trim the project: export the camera for the whole take (`camera-only`), and the screen the same way.
3. `node kit/angle.mjs --main public/face.mp4 --second "<the phone file>" --out public/face-b.mp4`. It finds the offset, converts the phone's HDR colour, keeps an upright phone upright, and writes a file with the main file's length and clock. Read its KIT line: "look" means the sound did not line up clearly, or the second camera ends early.
4. Measure lip sync on the second angle once against the main take's sound.
5. Make every cut with `cuts` on the Stage, so both angles get them. `faceB` and `faceBSize` from the KIT line; a part with `angle: 'b'` shows it. A change of angle is a cut: on a pause or a new thought, never in the middle of a sentence, and back to the main angle for anything shown on the screen.

## 13. Typing, close-ups and the phone

Most people watch on a phone. A full screen recording at 1080p puts text at about 3 pixels on a phone: nobody reads it.
- The typing zoom and close-ups (part 5, layouts) carry the screen. `textCrop()` gives the box; above twice the enlargement, `PromptCard`.
- In a vertical video the screen is never shown whole: a crop, a `CloseUp` or a `PromptCard`.
- The words a viewer must read stay on screen at least 1.5 s after the last one appears.

## 14. A call or an interview

Two people, one recording. What goes wrong here cannot be repaired afterwards, so most of the work is before the call.

**Before it starts:**
- **Headphones.** Ask, with the reason in one line: "Without them the other person is recorded twice, and I can't separate the two."
- **A test take is never skipped on a call.** Record 20 seconds in which the other person talks, then `node kit/sound.mjs echo <test take>`. "look" means the microphone hears the speakers: headphones on, test again.
- **Mute.** Say it before every call: muting yourself in Meet or Zoom does not mute the recording. The microphone goes on.
- **Space.** An hour and a half took about 19 GB. Check the free space (`df -h ~`) before a long call and say what you found.
- **The other person knows** they are recorded and that it may become a video. Ask the user whether they do. Only the user can answer that.

**Afterwards:**
- Look at the project first: a new one may open with the camera covering the screen. The recording is fine; the layout hides it.
- OpenScreen's own transcription can stop on a very long recording and lose everything before that point. Use `sound.mjs words`, which works in short pieces. For speech that mixes languages, a larger model is worth the wait: `--model medium` (and `--lang` with the language most of it is in).
- If `echo` finds a doubled voice in a recording that exists already, tell the user plainly: the other person's words cannot be trusted from the transcript. Quote them only after the user has listened to that moment.
- Give each person their own `<Captions>` (`speaker="second"` for the other one) and a name tag the first time they appear.
- What the other person says or shows is theirs. Their screen, their numbers and their clients go on the hide list (part 16) unless the user says they agreed.

## 15. Facts, before the cuts

A wrong claim in a published video costs the user their authority. So on every video with speech, before you offer a single cut:

1. Read the transcript and list every claim a viewer could look up: figures, dates, names, what a product or a company does. Leave out what only the speaker can know (their own story, their taste).
2. Look each one up on a page you can open now, and keep the link. What you remember is not a source.
3. Write `checks/facts.json` (the script's first lines show how) and run `node kit/facts.mjs checks/facts.json`. Three answers only: correct, wrong, not verified. Not verified is not wrong; say it that way.
4. A strange claim may be a misheard word. Listen for it in the transcript's unsure words before you call the speaker wrong.
5. **Show the wrong and the unverified ones first, then offer the cuts.** One menu each, always with these four: Keep it, with a fact-check note on screen / Cut it / Record it again / Keep it as it is. For a wrong claim the note is the recommended one. The note takes the tone of the video: in a joke it is light ("Fact check: that is an amla"), in a serious video it is the plain correction, as a `Label` for two to three seconds while the claim is said. A joke is no reason to drop the note; it is a reason to make it funny. The user decides. Nothing is cut or corrected without telling them.
6. `node kit/facts.mjs checks/facts.json --final` before the full render.

With no web access in this session, say that the facts could not be checked and list them, so the user can.

## 16. Private things on the screen

1. `node kit/private.mjs look public/screen.mp4 --out checks/private` and **read every still**. Look for other people's names, emails and phone numbers, customers and what they pay, revenue, private chats and notifications, passwords, keys and tokens, titles of other tabs, and products that are not public yet.
2. Hide only that. Everything else stays readable: the screen is why people are watching.
3. Write `checks/hide.json` (times in seconds of `screen.mp4`, boxes as shares of its picture; `keys` when the page scrolls) and run `private.mjs ask`. Show the sheet and ask **before the render**: "Blur all (Recommended) / Let me pick / Leave as it is". For picks: Blur, Show or Cut.
4. Give the list to the Stage as `hide`. A stretch on the list is never used for a `CloseUp`.
5. Listen for it too: a private name said aloud, or sitting in a caption or a title.
6. After the render, `private.mjs check` on the finished file, and look at every still.

A key or a password that was on screen is not safe just because it is blurred in the video. Tell the user to change it.

## 17. Music and sounds belong to the channel

**Music is a choice for every video, never a habit.** The library is `Brand/music/`.
- **The kit brings five tracks of its own** (by Professor Gargi, free to use in the user's videos, no credit needed): upbeat, playful, curious, calm and punchy. They are in the folder `music` at the top of the plugin, beside `scripts`. The first time a video wants music and the library has none of them, run `node kit/music.mjs starter "<the plugin's folder>/music"` (carry the folder across with your file tools if the plugin is on another computer), and tell the user in one line that these came with the kit and that their own tracks can be added.
- **A track with a credit line gets it.** When the track's entry in the library has a `credit` (the kit's own tracks do: "Music: Night Calm by Professor Gargi, from Creator Video Kit (https://reesgargi.com/kit)"), put it as the last line of the description you write for the video. Tell the user once that it is there. It is theirs to remove: the credit is welcome, not required.
- Decide the mood from the video first (a funny call, a calm explanation, a launch), then `node kit/music.mjs pick --mood ... --seconds ...`.
- If nothing fits, do not take the nearest one. Find a track in the user's stock library or make one with a tool they switched on, then `music.mjs add` it with its source and licence.
- **The user wants no music, or nothing fits and nothing can be found:** build for silence: every card gets its sound, the end card and the closing card together stay under three seconds, and no stretch without a voice runs longer than two.
- Tell the user in one line, before the full render: which track, why it fits, and that they can swap it. After their yes, `music.mjs used`.
- On a video over about five minutes, change the track at a chapter.
- `music.mjs list` says which moods the library has no track for (the kit's five leave serious and tense open). Offer to fill one when a video needs it, not all at once.

**Sounds are the opposite: the same twelve in every video**, so the channel sounds like itself. `sfx.mjs` puts them in the project. The kit's plain ones work from the first day. When the user wants their own, offer two or three for each job (their stock library first, then a generation tool), let them pick once, and `sfx.mjs save` them. After that they change only on the user's word.

## 18. When the video is approved

Run `node kit/tidy.mjs "<project folder>"` and offer to clear what the kit can make again: a short video's project can take 3 GB. Remove it only after their yes. The recordings, the code and the finished video stay.
