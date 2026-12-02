/*
 * Forsiden til skovapps.dk. Læser site.json fra samme mappe som siden og bygger
 * menu, hero, emnekortene, projekterne, tekstsiderne (Om, Kontakt …), Lyd & Galleri og footeren.
 *
 * Projekternes beskrivelse, projekt-introen og sidernes "indhold" skrives i Markdown
 * (se markdown.js). Alle andre tekstfelter indsættes som ren tekst.
 */
(function () {
    'use strict';

    // Indlæs markdown.js fra samme mappe som dette script (app/)
    const SCRIPT_URL = document.currentScript && document.currentScript.src;
    function hentMarkdown() {
        if (window.mguideMarkdown) return Promise.resolve();
        return new Promise(ok => {
            const s = document.createElement('script');
            s.src = new URL('markdown.js', SCRIPT_URL || location.href).href;
            s.onload = s.onerror = () => ok();
            document.head.append(s);
        });
    }
    const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // Markdown → HTML (falder tilbage til escapet tekst, hvis markdown.js ikke kunne hentes)
    const md = s => window.mguideMarkdown ? window.mguideMarkdown.vis(s || '') : esc(s);

    const IKONER = {
        projekter: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
        medier: '<rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>',
        person: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
        galleri: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
        lyd: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>',
        video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>',
        link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        burger: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
        maane: '<path d="M20.4 15.4A8.6 8.6 0 0 1 8.6 3.6a8.6 8.6 0 1 0 11.8 11.8z"/>',
        sol: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>',
        pil: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'
    };

    const svg = (navn, str = 36) =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="${str}" height="${str}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKONER[navn] || IKONER.link}</svg>`;

    // Opretter et element: el('div', {class: 'x', onclick: fn}, [børn eller tekst])
    function el(tag, attr = {}, boern = []) {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(attr)) {
            if (v == null) continue;
            if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
            else if (k === 'html') e.innerHTML = v;
            else if (k === 'text') e.textContent = v;
            else e.setAttribute(k, v);
        }
        (Array.isArray(boern) ? boern : [boern]).forEach(b => b != null && e.append(b));
        return e;
    }

    // Tillad kun http(s) og relative links (ingen javascript: o.l.)
    function sikkerUrl(url) {
        if (!url) return '';
        try {
            const u = new URL(url, location.href);
            return ['http:', 'https:'].includes(u.protocol) ? u.href : '';
        } catch (e) { return ''; }
    }

    // Link til en projektside. Sider på samme site får ?hjem=<forsiden>, så Hjem-knappen
    // i sider fra byggerne (Sidebygger, Album, Mediekort …) fører tilbage hertil.
    function projektUrl(p) {
        const url = sikkerUrl(p.url);
        if (!url || p.hjem === false) return url;
        const u = new URL(url);
        if (u.origin !== location.origin || u.searchParams.has('hjem')) return url;
        u.searchParams.set('hjem', location.origin + location.pathname + '#projekter');
        return u.href;
    }

    // ---------- Læsehjælp: skriftstørrelse og lys/mørk ----------
    // Som i byggerne (afsnit 5.5): -A/+A i trin af 0,1 mellem 0,85 og 1,7, og en knap til lys/mørk.
    // Valget huskes i browseren, så det gælder næste gang og på alle sider af sitet.
    const huskes = {
        hent: k => { try { return localStorage.getItem('skovapps-' + k); } catch (e) { return null; } },
        gem: (k, v) => { try { v == null ? localStorage.removeItem('skovapps-' + k) : localStorage.setItem('skovapps-' + k, v); } catch (e) { } }
    };
    let fs = Math.min(1.7, Math.max(0.85, parseFloat(huskes.hent('fs')) || 1));
    function saetFs(v) {
        fs = Math.round(Math.min(1.7, Math.max(0.85, v)) * 100) / 100;
        document.documentElement.style.setProperty('--fs', fs);
        huskes.gem('fs', fs === 1 ? null : fs);
    }
    const erMoerk = () => {
        const t = document.documentElement.dataset.tema;
        return t ? t === 'moerk' : matchMedia('(prefers-color-scheme: dark)').matches;
    };
    function saetTema(t) {
        if (t === 'lys' || t === 'moerk') document.documentElement.dataset.tema = t;
        else delete document.documentElement.dataset.tema;
    }
    saetFs(fs);
    saetTema(huskes.hent('tema'));

    function vaerktoej() {
        const temaKnap = el('button', { type: 'button' });
        const opdaterTemaKnap = () => {
            const m = erMoerk();
            temaKnap.innerHTML = svg(m ? 'sol' : 'maane', 20);
            temaKnap.setAttribute('aria-label', m ? 'Skift til lys baggrund' : 'Skift til mørk baggrund');
            temaKnap.title = temaKnap.getAttribute('aria-label');
        };
        temaKnap.addEventListener('click', () => {
            const ny = erMoerk() ? 'lys' : 'moerk';
            // Vælger man det samme som computerens indstilling, følger siden den igen
            const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'moerk' : 'lys';
            saetTema(ny);
            huskes.gem('tema', ny === system ? null : ny);
            opdaterTemaKnap();
        });
        matchMedia('(prefers-color-scheme: dark)').addEventListener('change', opdaterTemaKnap);
        opdaterTemaKnap();
        return el('div', { class: 'vaerktoej' }, [
            el('button', { type: 'button', class: 'lille-a', text: '-A', 'aria-label': 'Mindre skrift', title: 'Mindre skrift', onclick: () => saetFs(fs - 0.1) }),
            el('button', { type: 'button', text: '+A', 'aria-label': 'Større skrift', title: 'Større skrift', onclick: () => saetFs(fs + 0.1) }),
            temaKnap
        ]);
    }

    let G = null;          // indholdet af site.json
    const modaler = {};    // id -> modal-element

    // ---------- Modaler ----------
    function lavModal(id, { titel, farve, hoej, krop }) {
        const titelEl = el('h2', { id: `modal-${id}-titel`, text: titel || '' });
        const boks = el('div', { class: 'modal-boks' + (hoej ? ' hoej' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titelEl.id }, [
            el('div', { class: 'modal-top', style: farve ? `--top:${farve}` : null }, [
                titelEl,
                el('button', { class: 'luk', 'aria-label': 'Luk', onclick: lukModal, text: '✕' })
            ]),
            krop
        ]);
        boks.addEventListener('click', e => e.stopPropagation());
        const m = el('div', { class: 'modal', id: `modal-${id}`, onclick: lukModal }, boks);
        m._titel = titelEl;
        document.body.append(m);
        modaler[id] = m;
        return m;
    }

    function aabn(id, ekstra) {
        if (id === 'projekter') { lukModal(); visProjekter(); return; }
        lukModal(null, true);
        const m = modaler[id];
        if (!m) return;
        if (id === 'link') {
            m._titel.textContent = ekstra.titel;
            m.querySelector('iframe').src = ekstra.url;
        }
        m.classList.add('aaben');
        document.body.style.overflow = 'hidden';
        m.querySelector('.luk').focus();
        if (id !== 'link' && location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    }

    function lukModal(e, stille) {
        Object.values(modaler).forEach(m => {
            m.classList.remove('aaben');
            const f = m.querySelector('iframe');
            if (f) f.src = 'about:blank';
        });
        document.body.style.overflow = '';
        if (!stille && location.hash) history.replaceState(null, '', location.pathname + location.search);
    }

    function visProjekter() {
        const s = document.getElementById('projekter');
        if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // ---------- Projekter ----------
    // En flise: titel + "+". Klik folder flisen ud med billede og beskrivelse.
    // Den udfoldede flise er et link til projektets side (kun "×" folder den sammen igen).
    function lavFlise(p, i, alle) {
        const url = projektUrl(p);
        const foldId = 'flise-' + i;

        const plus = el('button', {
            class: 'plus', type: 'button', 'aria-expanded': 'false', 'aria-controls': foldId,
            'aria-label': 'Vis mere om ' + (p.titel || 'projektet'), text: '+'
        });

        // Beskrivelsen ligger inde i et link, så links i teksten vises som almindelig tekst
        const tekst = el('div', { class: 'flise-tekst', html: md(p.beskrivelse) });
        tekst.querySelectorAll('a').forEach(a => a.replaceWith(el('span', { class: 'ikke-link', text: a.textContent })));

        const billede = sikkerUrl(p.billede);
        const linkAttr = url
            ? { class: 'flise-link', href: url, target: p.nyFane ? '_blank' : null, rel: p.nyFane ? 'noopener' : null }
            : { class: 'flise-link' };
        const link = el(url ? 'a' : 'div', linkAttr, el('div', { class: 'flise-indhold' }, [
            billede ? el('img', { class: 'flise-billede', src: billede, alt: p.billedtekst || '', loading: 'lazy' }) : null,
            tekst,
            url ? el('span', { class: 'flise-gaa' }, [
                el('span', { text: p.knap || 'Gå til projektet' }),
                el('span', { html: svg('pil', 20) })
            ]) : null
        ]));

        const top = el('div', { class: 'flise-top' }, [
            el('div', { class: 'flise-titel' }, [
                el('h3', { text: p.titel || '' }),
                p.undertitel ? el('small', { text: p.undertitel }) : null
            ]),
            plus
        ]);
        const fold = el('div', { class: 'flise-fold', id: foldId }, link);
        fold.inert = true;   // lukket: indholdet kan hverken fokuseres eller læses op
        const flise = el('article', { class: 'flise' }, [top, fold]);

        const saetAaben = aaben => {
            flise.classList.toggle('aaben', aaben);
            plus.setAttribute('aria-expanded', String(aaben));
            plus.textContent = '+';
            plus.setAttribute('aria-label', (aaben ? 'Skjul ' : 'Vis mere om ') + (p.titel || 'projektet'));
            fold.inert = !aaben;
            flise._aaben = aaben;
        };
        flise._saetAaben = saetAaben;

        plus.addEventListener('click', e => {
            e.stopPropagation();
            const aaben = !flise._aaben;
            if (aaben) alle.forEach(f => f !== flise && f._aaben && f._saetAaben(false));   // kun én åben ad gangen
            saetAaben(aaben);
        });
        // Lukket: hele titellinjen folder ud. Åben: hele flisen er et link.
        top.addEventListener('click', () => {
            if (!flise._aaben) plus.click();
            else if (url) link.click();
        });
        return flise;
    }

    // ---------- Opbygning ----------
    function byg() {
        const f = G.farver || {};
        const map = { primaer: '--primaer', primaerMoerk: '--primaer-moerk', is: '--is', moerk: '--moerk', info: '--info', medier: '--medie', projekter: '--projekter' };
        for (const [k, v] of Object.entries(map)) if (/^#[0-9a-f]{3,8}$/i.test(f[k] || '')) document.documentElement.style.setProperty(v, f[k]);
        document.title = G.sideTitel || G.navn || 'skovapps.dk';
        if (G.beskrivelse) {
            let meta = document.querySelector('meta[name=description]');
            if (!meta) document.head.append(meta = el('meta', { name: 'description' }));
            meta.content = G.beskrivelse;
        }

        const menuPunkter = G.menu || [];
        const menuKnap = (p, mobil) => el('button', {
            text: p.tekst,
            onclick: () => { if (mobil) mobilmenu.classList.remove('aaben'); aabn(p.aabn); }
        });

        // Mobilmenu
        const mobilmenu = el('div', { id: 'mobilmenu' }, [
            el('button', { class: 'luk-mobil', 'aria-label': 'Luk menu', text: '✕', onclick: () => mobilmenu.classList.remove('aaben') }),
            ...menuPunkter.map(p => menuKnap(p, true))
        ]);

        // Nav
        const nav = el('nav', { class: 'nav' }, [
            el('a', { class: 'logo', href: location.pathname }, [
                el('span', { class: 'logo-maerke', text: G.logo?.bogstav || (G.navn || 'S')[0], 'aria-hidden': 'true' }),
                el('span', { class: 'logo-tekst brand' }, [
                    document.createTextNode(G.logo?.tekst || G.navn || ''),
                    el('span', { text: G.logo?.fremhaevet || '' })
                ])
            ]),
            el('div', { class: 'nav-hoejre' }, [
                el('div', { class: 'menu' }, menuPunkter.map(p => menuKnap(p, false))),
                vaerktoej(),
                el('button', { class: 'burger', 'aria-label': 'Åbn menu', html: svg('burger', 32), onclick: () => mobilmenu.classList.add('aaben') })
            ])
        ]);

        // Hero
        const h = G.hero || {};
        const billede = sikkerUrl(h.billede);
        const hero = el('header', {
            class: 'hero',
            style: billede ? `background-image:linear-gradient(rgba(20,32,43,.55),rgba(20,32,43,.7)),url("${billede.replace(/"/g, '%22')}")` : null
        }, [
            el('h1', { class: 'brand' }, [
                document.createTextNode(h.overskrift || ''),
                h.fremhaevet ? el('br') : null,
                h.fremhaevet ? el('span', { class: 'fremhaevet', text: h.fremhaevet }) : null
            ]),
            h.tekst ? el('p', { text: h.tekst }) : null
        ]);

        // Emnekort: Projekter, Lyd & Galleri og evt. en genvej til en tekstside (fx Om mig)
        const emne = (id, data, ikon, farveVar) => data && data.titel && el('div', {
            class: 'emne', role: 'button', tabindex: '0', style: `--farve:var(${farveVar})`,
            onclick: () => aabn(id),
            onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aabn(id); } }
        }, [
            el('div', { class: 'emne-ikon', html: svg(ikon) }),
            el('h3', { text: data.titel }),
            el('p', { text: data.tekst || '' }),
            el('span', { class: 'knap', text: data.knap || 'Åbn' })
        ]);

        const P = G.projekter || {};
        const punkter = P.punkter || [];
        const main = el('main', {}, [
            el('div', { class: 'emner' }, [
                punkter.length ? emne('projekter', P, 'projekter', '--primaer') : null,
                emne('medier', G.medier, 'medier', '--medie'),
                G.genvej && G.genvej.aabn ? emne(G.genvej.aabn, G.genvej, 'person', '--info') : null
            ].filter(Boolean))
        ]);

        if (punkter.length) {
            const fliser = [];
            punkter.forEach((p, i) => fliser.push(lavFlise(p, i, fliser)));
            main.append(el('section', { class: 'projekter-sektion', id: 'projekter', 'aria-labelledby': 'projekter-titel' }, [
                el('h2', { class: 'brand', id: 'projekter-titel', text: P.sektionsTitel || P.titel || 'Projekter' }),
                P.intro ? el('div', { class: 'projekter-intro', html: md(P.intro) }) : null,
                el('div', { class: 'fliser' }, fliser),
                el('div', { class: 'glow a' }),
                el('div', { class: 'glow b' })
            ]));
        }

        const footer = el('footer', {}, [
            G.footer?.linje1 ? el('p', { class: 'f1', text: G.footer.linje1 }) : null,
            G.footer?.linje2 ? el('p', { class: 'f2', text: G.footer.linje2 }) : null
        ]);

        document.body.replaceChildren(mobilmenu, nav, hero, main, footer);

        // ----- Modaler -----
        lavModal('link', { titel: '', hoej: true, krop: el('iframe', { title: 'Indhold', src: 'about:blank' }) });

        if (G.medier) {
            const kort = (G.medier.links || []).map(l => {
                const url = sikkerUrl(l.url);
                const farve = /^#[0-9a-f]{3,8}$/i.test(l.farve || '') ? `--farve:${l.farve}` : null;
                const indhold = [
                    el('div', { class: 'emne-ikon', html: svg(l.type || 'link', 32) }),
                    el('h4', { class: 'brand', text: l.titel }),
                    el('p', { text: l.tekst || '' }),
                    el('span', { class: 'knap', text: l.knap || (l.nyFane ? 'Åbn i ny fane' : 'Åbn') })
                ];
                if (l.nyFane) {
                    return el('a', { class: 'medie', href: url, target: '_blank', rel: 'noopener', style: farve }, indhold);
                }
                return el('button', { class: 'medie', style: farve, onclick: () => aabn('link', { titel: l.titel, url }) }, indhold);
            });
            lavModal('medier', {
                titel: G.medier.vinduesTitel || G.medier.titel, farve: 'var(--medie)',
                krop: el('div', { class: 'modal-krop graa' }, el('div', { class: 'medie-grid' }, kort))
            });
        }

        (G.sider || []).forEach(s => {
            lavModal(s.id, { titel: s.titel, farve: 'var(--info)', krop: el('div', { class: 'modal-krop' }, el('div', { class: 'tekst', html: md(s.indhold) })) });
        });

        // Direkte link til et vindue eller til projekterne, fx …/#om, #medier, #projekter
        const fraHash = () => {
            const h = decodeURIComponent(location.hash.slice(1));
            if (h === 'projekter') { setTimeout(visProjekter, 50); return; }
            if (modaler[h] && h !== 'link') aabn(h);
        };
        fraHash();
        window.addEventListener('hashchange', fraHash);
        document.addEventListener('keydown', e => { if (e.key === 'Escape') lukModal(); });
    }

    // Forhåndsvisning fra redigeringssiden: ?kladde læser en kladde fra denne browsers localStorage
    const KLADDE = new URLSearchParams(location.search).has('kladde');
    function hentKladde() {
        try { return JSON.parse(localStorage.getItem('skovapps-kladde:' + new URL('.', location.href).href)); }
        catch (e) { return null; }
    }

    hentMarkdown().then(() => KLADDE && hentKladde()
        ? hentKladde().site
        : fetch('site.json', { cache: 'no-cache' })
            .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }))
        .then(data => {
            G = data; byg();
            if (KLADDE) document.body.prepend(el('div', {
                style: 'background:#fde047;color:#111;text-align:center;padding:.4rem;font-weight:600',
                text: 'Forhåndsvisning af kladde – ikke gemt på serveren'
            }));
        })
        .catch(err => {
            document.body.replaceChildren(el('div', { class: 'fejl' }, [
                el('h2', { text: 'Siden kunne ikke indlæses' }),
                el('p', { text: 'Tjek at site.json ligger i samme mappe og er gyldig JSON. (' + err.message + ')' }),
                el('p', { text: 'Bemærk: siden skal åbnes via en webserver, ikke direkte som fil.' })
            ]));
        });
})();
