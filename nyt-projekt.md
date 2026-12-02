Nyt projekt: skovapps.dk – en simpel personlig hjemmeside (statisk, ingen PHP) til mit eget webhotel.

Udgangspunkt: kopiér app/ fra repoet pelovskov/mguide (tilføj det med læseadgang) og tilpas:
- Behold: forsiden (hero, menu, footer), tekstsider (Om, Kontakt), Lyd & Galleri, Markdown (markdown.js),
  redigeringssiden (editor.html) med kladde/forhåndsvisning/Gem guide.json.
- Fjern: kortet, kort.html/kort.js, fanerne Kort og Steder.
- Fakta erstattes af "Projekter" (4–8 stk.): titel + "+"; ved klik foldes en flise ud med billede og
  lidt mere beskrivelse (Markdown), og hele flisen er et link til projektets side
  (lavet i sidebyggeren fra FRI-projektet i repoet clcode).
- Projekterne vises fast på forsiden (alle, ikke 4 tilfældige som "Hvad vil du vide?" i mguide).
- Ét site – ikke flere guides. Indhold i én JSON-fil.
- Lav en kort README og opdatér/tilpas vejledningen fra mguide/vejledning, hvis det giver mening.