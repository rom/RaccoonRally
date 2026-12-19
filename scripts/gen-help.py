#!/usr/bin/env python3
# Generates web/help/index.html (the bilingual online manual) from the i18n
# files and the level table. Run from anywhere: python3 scripts/gen-help.py
import json, re, html, os
W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','web')+os.sep
en=json.load(open(W+'i18n/en.json')); sv=json.load(open(W+'i18n/sv.json'))
src=open(W+'js/game/levels.js').read()
levels=[(int(n),env,view,typ) for n,env,view,typ in re.findall(r"L\((\d+), '(\w+)', '(\w+)', '(\w+)'",src)]
assert len(levels)==40
personas=[('rocco','tailwhip',(6,6,7,6,6,7)),('trixie','dash',(9,7,4,7,6,6)),('bruno','bellyflop',(4,4,10,3,8,5)),
 ('whiskerton','gadget',(5,5,4,6,5,10)),('ziggy','kickflip',(8,10,5,4,6,8)),('mags','knit',(5,5,5,10,7,6)),
 ('pip','squeeze',(7,8,3,9,5,4)),('nori','tornado',(7,7,8,8,6,5))]
e=html.escape
missions=['loot','stuck','chaos','brawl','race','climb','escape','boss','drive','chase','flee','eatoff','rhythm']
mview={'drive':'fpv','chase':'fpv','flee':'fpv','eatoff':'mini','rhythm':'mini'}
diffs=[('super-easy',0.5,5),('easy',0.75,4),('normal',1,3),('hard',1.4,3),('super-hard',1.9,2),('insane',2.6,1)]

T={
'en':dict(
 title='Raccoon Rally – Online help', back='← Back to the game', toggle='På svenska',
 lead=en['tagline']+' The complete guide to sneaking, snacking and general mayhem.',
 toc='Contents',
 sections=['Getting started','Controls','Missions','The raccoons','Difficulty','Progression & bosses','All 40 levels','Top 10','Settings','Demo mode','Arcade Launcher','FAQ'],
 start=['Open the game and press <b>New Game</b>. Pick one of eight raccoons – each has different stats and a unique special move – and press <b>Let\'s roll!</b>',
  'Every level starts with a short briefing. Complete the goal shown in the HUD before the timer runs out. Win to unlock the next level; <b>Continue</b> on the title screen picks up your current run, and the <b>Level Map</b> lets you replay any level you have unlocked.',
  'Level 1 is a tutorial: on-screen hints teach you to move, jump, sneak, hide, climb and whack.'],
 kb='Keyboard (defaults)', key='Key', action='Action', what='What it does',
 keys=[('← → / A D','left'),('↑ / W','up'),('↓ / S','down'),('Space','jump'),('J / Z','attack'),('K / X','special'),('E / C','interact'),('Esc / P','pause')],
 rebind='All keys can be rebound under <b>Settings → Controls</b> (two keys per action).',
 mtype='Mission', view='View', stats=['Speed','Jump','Strength','Stealth','Stamina','Driving'],
 race_intro='There are 13 mission types. Most are 2D side-view levels; some are played in first person, and two are mini-games.',
 rac_intro='Stats go from 1 to 10. Specials cost stamina.',
 diff_intro='Choose the difficulty under <b>Settings → Game</b>. A new difficulty applies to the next new game. Harder settings mean faster, sharper-eyed enemies who hit harder, less time and fewer lives – but a bigger score multiplier.',
 dh=('Difficulty','Score multiplier','Lives'),
 prog=['Every level won gives <b>XP</b>, <b>+3 stamina</b> and <b>+2 strength</b>. Stronger raccoons hit harder and last longer. Collect enough XP and you <b>rank up</b>.',
  'Your score per level is made of points, a time bonus and a no-damage bonus, multiplied by the difficulty. Lose all your lives and it\'s <b>Game Over</b>.',
  'Every tenth level is a boss fight. Bosses flash when they are vulnerable – that\'s when hits count double. A short film plays before each one.'],
 bossh=('Level','Boss'), mega=' (mega boss)',
 lvl_intro='Finish a level to unlock the next one.', lh=('#','Title','Where','View','Mission'),
 top='When a run ends you can enter a name (1–16 letters, digits, spaces or . - _ \') for the Top 10. The list can be filtered by difficulty. If the server cannot be reached, the score is saved locally.',
 sets=[('Game','Language (English / Svenska), difficulty, film subtitles, player name.'),
  ('Display','Theme (Classic dusk, Midnight, Neon alley, Forest, High contrast), accent colour, graphics quality (Auto / High / Low), screen shake, reduce flashing, show FPS, touch controls (Auto / On / Off), fullscreen.'),
  ('Sound','Music volume and sound effects volume.'),
  ('Controls','Rebind every action (two keys each) or reset to the defaults. Gamepad layout is shown here too.'),
  ('Data','Progress, settings and the current run are stored in this browser only. Reset progress forgets unlocked levels and best scores.')],
 demo='Leave the game on the title screen for a while and the raccoons start playing a demo by themselves. Press any button to take over.',
 arcade='When Raccoon Rally is started from the Arcade Launcher, the menu shows <b>Quit to Arcade</b>. You can also <b>hold Esc</b> to return to the launcher.',
 faq=[('There is no sound!','Browsers only allow audio after you interact with the page. Click, tap or press a key once and the music starts. Also check the volumes in Settings → Sound.'),
  ('Where is my progress saved?','In your browser (localStorage). Nothing about you leaves the browser except a name and score when you submit to the Top 10. Clearing site data or using another browser/device starts fresh.'),
  ('I keep getting stuck in pet doors!','Mash ← → to wiggle free. Or play Pip, whose Squeeze never gets stuck.'),
  ('It runs slowly on my device.','Set Graphics quality to Low (faster) and turn off Show FPS and screen shake.'),
  ('Flashing effects bother me.','Turn on Reduce flashing under Settings → Display.')],
 foot='Raccoon Rally is a free, open-source browser game. All graphics, music and sound are generated in your browser by code.'),
'sv':dict(
 title='Raccoon Rally – Onlinehjälp', back='← Tillbaka till spelet', toggle='In English',
 lead=sv['tagline']+' Den kompletta guiden till smygande, snaskande och allmänt rabalder.',
 toc='Innehåll',
 sections=['Kom igång','Kontroller','Uppdrag','Tvättbjörnarna','Svårighetsgrad','Utveckling & bossar','Alla 40 banor','Topp 10','Inställningar','Demoläge','Arcade Launcher','Vanliga frågor'],
 start=['Öppna spelet och tryck på <b>Nytt spel</b>. Välj en av åtta tvättbjörnar – alla har olika egenskaper och ett unikt specialdrag – och tryck på <b>Kör hårt!</b>',
  'Varje bana börjar med en kort genomgång. Klara målet som visas i HUD:en innan tiden tar slut. Vinn för att låsa upp nästa bana; <b>Fortsätt</b> på titelskärmen tar upp ditt pågående spel, och på <b>Bankartan</b> kan du spela om alla banor du låst upp.',
  'Bana 1 är en övningsbana: tips på skärmen lär dig att gå, hoppa, smyga, gömma dig, klättra och dänga till.'],
 kb='Tangentbord (standard)', key='Tangent', action='Handling', what='Vad den gör',
 keys=[('← → / A D','left'),('↑ / W','up'),('↓ / S','down'),('Space','jump'),('J / Z','attack'),('K / X','special'),('E / C','interact'),('Esc / P','pause')],
 rebind='Alla tangenter kan bytas under <b>Inställningar → Kontroller</b> (två tangenter per handling).',
 mtype='Uppdrag', view='Vy', stats=['Fart','Hopp','Styrka','Smyg','Ork','Körning'],
 race_intro='Det finns 13 sorters uppdrag. De flesta är 2D-banor från sidan; några spelas i förstaperson och två är minispel.',
 rac_intro='Egenskaperna går från 1 till 10. Specialdrag kostar ork.',
 diff_intro='Välj svårighetsgrad under <b>Inställningar → Spel</b>. En ny svårighetsgrad gäller från nästa nya spel. Svårare nivåer betyder snabbare fiender med skarpare blick som slår hårdare, mindre tid och färre liv – men en större poängmultiplikator.',
 dh=('Svårighetsgrad','Poängmultiplikator','Liv'),
 prog=['Varje vunnen bana ger <b>XP</b>, <b>+3 ork</b> och <b>+2 styrka</b>. Starkare tvättbjörnar slår hårdare och håller längre. Samla tillräckligt med XP så får du <b>ny rang</b>.',
  'Banpoängen består av poäng, tidsbonus och oskadd-bonus, multiplicerat med svårighetsgraden. Förlorar du alla liv är det <b>Game Over</b>.',
  'Var tionde bana är en bossfajt. Bossar blinkar när de är sårbara – då räknas träffarna dubbelt. En kort film visas före varje boss.'],
 bossh=('Bana','Boss'), mega=' (megaboss)',
 lvl_intro='Klara en bana för att låsa upp nästa.', lh=('#','Titel','Var','Vy','Uppdrag'),
 top='När ett spel tar slut kan du skriva in ett namn (1–16 bokstäver, siffror, mellanslag eller . - _ \') till Topp 10. Listan kan filtreras på svårighetsgrad. Går servern inte att nå sparas poängen lokalt.',
 sets=[('Spel','Språk (English / Svenska), svårighetsgrad, filmtextning, spelarnamn.'),
  ('Bild','Tema (Klassisk skymning, Midnatt, Neongränd, Skog, Hög kontrast), accentfärg, grafikkvalitet (Auto / Hög / Låg), skärmskakning, minska blinkningar, visa FPS, pekkontroller (Auto / På / Av), helskärm.'),
  ('Ljud','Musikvolym och volym för ljudeffekter.'),
  ('Kontroller','Byt tangent för varje handling (två var) eller återställ standard. Här visas även handkontrollens knappar.'),
  ('Data','Framsteg, inställningar och pågående spel sparas bara i den här webbläsaren. Nollställ framsteg glömmer upplåsta banor och bästa poäng.')],
 demo='Låt spelet stå på titelskärmen en stund så börjar tvättbjörnarna spela en demo helt själva. Tryck på valfri knapp för att ta över.',
 arcade='När Raccoon Rally startas från Arcade Launcher visar menyn <b>Tillbaka till arkaden</b>. Du kan också <b>hålla in Esc</b> för att återvända till launchern.',
 faq=[('Det hörs inget ljud!','Webbläsare tillåter bara ljud efter att du interagerat med sidan. Klicka, tryck eller tryck på en tangent en gång så startar musiken. Kolla även volymerna under Inställningar → Ljud.'),
  ('Var sparas mina framsteg?','I din webbläsare (localStorage). Inget om dig lämnar webbläsaren utom namn och poäng när du skickar in till Topp 10. Rensar du webbplatsdata eller byter webbläsare/enhet börjar du om.'),
  ('Jag fastnar hela tiden i kattluckor!','Hamra ← → för att vicka dig loss. Eller spela Pip, vars Klämmis aldrig fastnar.'),
  ('Det går segt på min enhet.','Sätt Grafikkvalitet till Låg (snabbare) och stäng av Visa FPS och skärmskakning.'),
  ('Blinkande effekter stör mig.','Slå på Minska blinkningar under Inställningar → Bild.')],
 foot='Raccoon Rally är ett gratis webbläsarspel med öppen källkod. All grafik, musik och ljud skapas med kod direkt i din webbläsare.'),
}
ids=['start','controls','missions','raccoons','difficulty','progression','levels','top10','settings','demo','arcade','faq']

def section(lang):
  t=T[lang]; s=en if lang=='en' else sv; o=[]
  a=o.append
  sid=lambda i: f'{lang}-{ids[i]}'
  a(f'<section lang="{lang}" class="lang" id="{lang}">')
  a(f'<header class="hero"><img src="../img/favicon.svg" alt="" class="logo" width="96" height="96"><div><h1>Raccoon Rally</h1><p class="lead">{e(t["lead"])}</p></div></header>')
  a(f'<nav class="toc" aria-label="{t["toc"]}"><h2>{t["toc"]}</h2><ol>'+''.join(f'<li><a href="#{sid(i)}">{e(x)}</a></li>' for i,x in enumerate(t['sections']))+'</ol></nav>')
  def h(i): a(f'<h2 id="{sid(i)}">{e(t["sections"][i])}</h2>')
  a('<div class="panel">'); h(0); [a(f'<p>{p}</p>') for p in t['start']]; a('</div>')
  # controls
  a('<div class="panel">'); h(1); a(f'<h3>{t["kb"]}</h3><div class="scroll"><table><thead><tr><th>{t["key"]}</th><th>{t["action"]}</th><th>{t["what"]}</th></tr></thead><tbody>')
  for k,act in t['keys']:
    label = s['act.left']+' / '+s['act.right'] if act=='left' else s['act.'+act]
    desc = s['help.act.left']+'; '+s['help.act.right'] if act=='left' else s['help.act.'+act]
    a(f'<tr><td><kbd>{e(k)}</kbd></td><td>{e(label)}</td><td>{e(desc)}</td></tr>')
  a(f'</tbody></table></div><p>{t["rebind"]}</p>')
  a(f'<h3>{e(s["help.pad"])}</h3><p>{e(s["help.padtext"])}</p><h3>{e(s["help.touch"])}</h3><p>{e(s["help.touchtext"])}</p></div>')
  # missions
  a('<div class="panel">'); h(2); a(f'<p>{t["race_intro"]}</p><dl class="missions">')
  for m in missions:
    v=s['badge.'+mview.get(m,'2d')]
    a(f'<dt>{e(s["mission."+m])} <span class="badge">{e(v)}</span></dt><dd>{e(s["help.mission."+m])}<br><span class="tip">{e(re.sub(r"\{(\w+)\}", lambda x: {"interact":"E","attack":"J","special":"K","jump":"Space"}[x.group(1)], s.get("tip."+m) or s["tip.fpv"]))}</span></dd>')
  a('</dl></div>')
  # raccoons
  a('<div class="panel">'); h(3); a(f'<p>{t["rac_intro"]}</p><div class="cards">')
  for pid,sp,st in personas:
    name,_,desc=s['special.'+sp].partition(' – ')
    a(f'<article class="card"><h3>{e(s["persona."+pid+".name"])}</h3><p class="sub">{e(s["persona."+pid+".title"])}</p><p>{e(s["persona."+pid+".bio"])}</p><p class="quip">“{e(s["persona."+pid+".quip"])}”</p>')
    a('<ul class="stats">'+''.join(f'<li><span>{e(lbl)}</span><meter min="0" max="10" value="{v}">{v}/10</meter><b>{v}</b></li>' for lbl,v in zip(t['stats'],st))+'</ul>')
    a(f'<p class="special"><b>{e(name)}</b> – {e(desc)}</p></article>')
  a('</div></div>')
  # difficulty
  a('<div class="panel">'); h(4); a(f'<p>{t["diff_intro"]}</p><div class="scroll"><table><thead><tr>'+''.join(f'<th>{x}</th>' for x in t['dh'])+'</tr></thead><tbody>')
  for d,m,l in diffs:
    ms=('×'+str(m)) if lang=='en' else ('×'+str(m).replace('.',','))
    a(f'<tr><td>{e(s["diff."+d])}</td><td>{ms}</td><td>{l}</td></tr>')
  a('</tbody></table></div></div>')
  # progression
  a('<div class="panel">'); h(5); [a(f'<p>{p}</p>') for p in t['prog']]
  a(f'<div class="scroll"><table><thead><tr><th>{t["bossh"][0]}</th><th>{t["bossh"][1]}</th></tr></thead><tbody>')
  for n,b in [(10,'brutus'),(20,'gary'),(30,'tony'),(40,'robosweeper')]:
    a(f'<tr><td>{n}</td><td>{e(s["boss."+b])}{t["mega"] if n==40 else ""}</td></tr>')
  a('</tbody></table></div></div>')
  # levels
  a('<div class="panel">'); h(6); a(f'<p>{t["lvl_intro"]}</p><div class="scroll"><table class="levels"><thead><tr>'+''.join(f'<th>{x}</th>' for x in t['lh'])+'</tr></thead><tbody>')
  for n,env,view,typ in levels:
    cls=' class="boss"' if n%10==0 else ''
    a(f'<tr{cls}><td>{n}</td><td>{e(s[f"level.{n}.title"])}</td><td>{e(s["env."+env])}</td><td>{e(s["badge."+view])}</td><td>{e(s["mission."+typ])}</td></tr>')
  a('</tbody></table></div></div>')
  a('<div class="panel">'); h(7); a(f'<p>{t["top"]}</p></div>')
  a('<div class="panel">'); h(8); a('<dl>'+''.join(f'<dt>{e(k)}</dt><dd>{e(v)}</dd>' for k,v in t['sets'])+'</dl></div>')
  a('<div class="panel">'); h(9); a(f'<p>{t["demo"]}</p></div>')
  a('<div class="panel">'); h(10); a(f'<p>{t["arcade"]}</p></div>')
  a('<div class="panel">'); h(11)
  for q,ans in t['faq']: a(f'<details><summary>{e(q)}</summary><p>{e(ans)}</p></details>')
  a('</div>')
  a(f'<footer><p>{e(t["foot"])}</p><p><a class="btn" href="../">{e(t["back"])}</a></p></footer>')
  a('</section>')
  return '\n'.join(o)

page=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1b1430">
<meta name="description" content="Raccoon Rally online help: controls, missions, raccoons, levels and settings. / Onlinehjälp för Raccoon Rally.">
<title>Raccoon Rally – Help / Hjälp</title>
<link rel="icon" href="../img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="help.css">
<script src="help.js" defer></script>
</head>
<body>
<div class="topbar"><a class="btn" href="../" id="backlink">← Raccoon Rally</a><button type="button" id="langtoggle" class="btn hidden" data-en="På svenska" data-sv="In English">På svenska</button></div>
<main class="wrap">
{section('en')}
{section('sv')}
</main>
</body>
</html>
'''
open(W+'help/index.html','w').write(page)
