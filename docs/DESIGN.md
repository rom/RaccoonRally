# Raccoon Rally — Game design

Raccoon Rally is a quirky arcade game about a crew of sneaky raccoons. While the
humans are at work, the raccoons raid homes, garages, cars and shops for food.
They get stuck in pet doors and wiggle loose, and they climb things and then
refuse to come down. They steal ride-on mowers and ice-cream trucks, out-eat and
out-dance rival gangs, and cause as much harmless chaos as they can. The tone is
cartoon slapstick: nobody gets hurt and everybody gets sticky.

![Title](images/title.jpg)

## Pillars

1. **Personality first.** Every raccoon, human, pet and boss has a silhouette,
   a walk, idle fidgets and a voice pitch of its own. Animations are procedural
   (squash and stretch, secondary motion on tails, bellies and hats), so they
   stay smooth at any resolution from a phone to a 4K TV.
2. **Variety over grind.** The 40 levels cycle through 13 mission types, three
   views (2D side view, first-person "FPV" and arcade minigames) and seven
   environments. No two levels in a row play the same way.
3. **Short and readable.** A level lasts 40–120 seconds. Its goal is always on
   screen, and a briefing card explains it before it starts.
4. **Friendly to every player.** Six difficulty levels, rebindable keys,
   gamepad and touch input, a high-contrast theme, options to turn off
   screen shake and reduce flashing, and film subtitles in English and
   Swedish.

## The crew

| Raccoon | Title | Strengths | Special (`E` / Y) |
|---|---|---|---|
| **Rocco** | The Boss of the Bins | balanced, strong, good driver | *Tail Whip*: a spinning tail smack that knocks back everything around you |
| **Trixie** | The Speed Bandit | fastest runner | *Turbo Dash*: a burst of speed that zooms through enemies |
| **Bruno** | The Big Snack | strength 10, lots of stamina | *Belly Flop*: land with a shockwave (use it in the air) |
| **Sir Whiskerton** | The Gentleman Engineer | best driver (handling 10) | *Gadget*: a remote-controlled rubber chicken that distracts everyone |
| **Ziggy** | The Skate Punk | highest jump | *Kickflip*: an air trick that bonks heads and gives a double jump |
| **Granny Mags** | The Silent Knitter | stealth 10 | *Yarn Net*: a knitted net that tangles up enemies |
| **Pip** | The Tiny Menace | tiny and sneaky | *Squeeze*: goes tiny-flat to slip past anyone and never get stuck |
| **Nori** | The Trash Ninja | strong and stealthy | *Tornado Kick*: a spinning flurry that hits everything near you |

Each stat (speed, jump, strength, stealth, stamina, handling, rated 1–10)
feeds the engines directly:

- *Speed* and *jump* set the run and jump physics.
- *Strength* sets attack damage and how fast you wiggle out of traps.
- *Stealth* shrinks the humans' vision cones.
- *Stamina* sets the stamina pool used for sprint, climbing and specials.
- *Handling* sets the steering in FPV vehicles.

![Character select](images/characters.jpg)

### Rival gangs

| Gang | Colour | Turf |
|---|---|---|
| Swamp Rats | green bandanas | the woods |
| Dumpster Dukes | brown | the city dump |
| Uptown Bandits | purple, sunglasses | the suburbs |
| Alley Cats (not actual cats) | red | the city and the school |

### Humans and other animals

There are a homeowner with a broom, a dad at the barbecue, a chef with a
cleaver, a security guard with a flashlight, a janitor, a teacher, kids, a
mail carrier, a jogger, a pizza courier and a parking-lot driver. The animals
are a dog, a cat, an angry goose and a robot vacuum ("roomba"). Every human
has a vision cone. Humans get suspicious, then chase, and finally give up,
puffing.

## Views and mission types

| View | Type | Goal |
|---|---|---|
| 2D | **loot** | Collect N pieces of food before time runs out, without getting caught |
| 2D | **chaos** | Fill the chaos meter: knock over bins, gnomes and pots, start sprinklers, honk horns, scare humans |
| 2D | **brawl** | Beat a rival gang with a few allies at your side |
| 2D | **race** | Race rival raccoons over obstacles to the finish |
| 2D | **climb** | Climb a tower to the prize at the top, then get back down (you are scared on the way) |
| 2D | **stuck** | Raid a house full of pet doors, jars and vending machines; mash to wiggle loose when stuck |
| 2D | **escape** | You got locked in a garage or shed: push boxes, find the exit, avoid robot vacuums |
| 2D | **boss** | Defeat a boss with its own attack patterns and weak points |
| FPV | **drive** | Take a stolen mower, shopping cart, golf cart or ice-cream truck to the finish |
| FPV | **chase** | Catch a pizza scooter, a squirrel or a limousine |
| FPV | **flee** | Outrun a street sweeper or a tow truck (with a rear-view mirror) |
| Mini | **eatoff** | Eating contest: mash to bite, but don't choke |
| Mini | **rhythm** | Dance-off on the beat, with arrows in time with the music |

## The 40 levels

There is a boss every 10 levels, and the megaboss comes at level 40.

| # | Environment | View | Mission | Notes |
|---|---|---|---|---|
| 1 | woods | 2D | loot | tutorial, dawn |
| 2 | woods | 2D | race | vs Swamp Rats |
| 3 | backyard | 2D | loot | barbecue dad |
| 4 | backyard | 2D | chaos | homeowner and dog |
| 5 | suburbs | FPV | drive | ride-on mower |
| 6 | woods | 2D | brawl | Swamp Rats |
| 7 | backyard | 2D | stuck | house, cat, pet door, jar |
| 8 | dump | mini | eat-off | Dumpster Dukes |
| 9 | suburbs | FPV | chase | pizza scooter |
| **10** | backyard | 2D | **boss** | **Brutus the Bulldog** |
| 11 | suburbs | 2D | loot | house at night |
| 12 | parking | FPV | drive | shopping cart |
| 13 | suburbs | 2D | climb | 1500 px tower |
| 14 | city | 2D | loot | bakery with two chefs |
| 15 | behind the school | 2D | chaos | janitor, kids, goose |
| 16 | dump | 2D | brawl | Dumpster Dukes |
| 17 | parking | 2D | escape | locked garage |
| 18 | city | FPV | flee | street sweeper |
| 19 | school | mini | dance-off | Alley Cats, 108 bpm |
| **20** | suburbs | 2D | **boss** | **Gary from the HOA** |
| 21 | woods | FPV | chase | squirrel |
| 22 | city | 2D | loot | food court |
| 23 | parking | 2D | climb | parking tower |
| 24 | dump | 2D | race | Dumpster Dukes |
| 25 | suburbs | FPV | drive | golf cart |
| 26 | backyard | 2D | brawl | Uptown Bandits |
| 27 | city | 2D | stuck | vending machines |
| 28 | school | 2D | loot | cafeteria |
| 29 | city | 2D | chaos | guard, mail carrier, jogger, dog |
| **30** | dump | 2D | **boss** | **Big Tony**, King of the Dump |
| 31 | parking | FPV | flee | tow truck |
| 32 | woods | mini | dance-off | Swamp Rats, 124 bpm |
| 33 | backyard | 2D | escape | locked shed |
| 34 | city | FPV | drive | ice-cream truck |
| 35 | school | 2D | brawl | Alley Cats, 12 foes |
| 36 | dump | mini | eat-off | Dumpster Dukes rematch |
| 37 | city | 2D | climb | skyscraper |
| 38 | parking | 2D | loot | night lot |
| 39 | city | FPV | chase | the Mayor's limo |
| **40** | city | 2D | **MEGABOSS** | **The ROBOSWEEPER 9000** (driven by the Mayor) |

Each boss has an intro film, telegraphed attacks and a *vulnerable* window
that you have to read. Hits outside it do 40 % damage, and hits inside it do
double. Bosses also change tactics: Gary whistles for his chihuahuas, Big
Tony calls in "the boys" at half health, and the Robosweeper has three
phases, each faster than the last.

![Megaboss](images/megaboss-robosweeper.jpg)

## Progression

- **XP** for a win: `round((80 + level × 25) × difficulty multiplier)`.
- **Growth** for each level won: **+3 stamina** and **+2 strength**, on top of
  the raccoon's base stats. They make you visibly tougher through a run.
- **Rank**: `1 + floor(sqrt(xp / 120))`, shown on the results screen with a
  fanfare when it goes up.
- **Lives**: losing a level costs one life, and you retry the level. With no
  lives left the run is over. Your best run is entered in the **Top 10**
  for its difficulty.
- **Unlocks**: the level map unlocks levels as you win them. Continue resumes
  the saved run (stored in the browser).

### Score

```
level score = (base + time bonus + no-damage bonus + KOs × 40 + chaos × 4) × difficulty multiplier
```

Each mission fills in `base` from what you did. Examples: KOs (+120),
breaking free of a jar (+200), reaching a climb prize (+800), winning a race
(+600) and defeating a boss (+1500 + 60 × level). The time bonus is 15 points
per second left, and in a dance-off it is 10 per note of your best combo.

## Difficulty

| | super easy | easy | normal | hard | super hard | insane |
|---|---|---|---|---|---|---|
| score × | 0.5 | 0.75 | 1 | 1.4 | 1.9 | 2.6 |
| enemy speed | 0.55 | 0.75 | 1 | 1.15 | 1.3 | 1.5 |
| damage taken | 0.35 | 0.6 | 1 | 1.35 | 1.7 | 2.2 |
| time limits | 1.6 | 1.3 | 1 | 0.88 | 0.78 | 0.68 |
| enemy vision | 0.6 | 0.8 | 1 | 1.2 | 1.4 | 1.65 |
| enemy health | 1.8 | 1.35 | 1 | 0.85 | 0.7 | 0.55 |
| AI skill | 0.5 | 0.7 | 1 | 1.15 | 1.3 | 1.5 |
| lives | 5 | 4 | 3 | 3 | 2 | 1 |

Enemy health is the player's handicap ("hp" in `levels.js`), so on harder
settings *your* health is lower. Bosses scale with AI skill instead.

## Films

Cutscenes use the same procedural art in letterbox format, with camera
moves, fades and subtitles:

- the intro;
- one intro film for each boss;
- an ending with credits after level 40.

Any key or button skips them. "Watch Intro" on the title screen replays the
intro.

## Audio

All music and sound is synthesised at run time with WebAudio, so there are no
audio files. Each level gets its own track, generated deterministically from
its number and environment: tempo, scale, drum pattern, bass line and lead
instrument. Bosses get their own themes. The dance-off music is
beat-exact, because the arrows are timed to it. Sound effects (bites,
honks, crashes, boings, the goose) are small synth patches.

## Demo mode

The title screen starts an attract-mode demo after 45 seconds idle (see
`-demo-idle`), or `?demo` starts it directly. The demo plays a playlist of
levels with an autopilot that uses the same controls a player would. Any
key or button returns to the title screen. `?autoplay` lets the autopilot
play a real run without the demo banner. It is useful for tests.
