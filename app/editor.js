/*
 * Redigeringsside for site.json (skovapps.dk).
 * Kører udelukkende i browseren: intet skrives på serveren. Kladder gemmes i
 * localStorage, og den færdige site.json hentes ned og uploades manuelt.
 */
(function () {
    'use strict';

    // ---------- Tilstand ----------
    const S = { site: null };
    let aendret = false;
    let fane = 'generelt';
    const aabne = new WeakMap();      // liste -> Set af åbne indeks
    let titelOpdaterere = [];         // funktioner der genberegner element-titler

    const $ = id => document.getElementById(id);

    function el(tag, attr = {}, boern = []) {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(attr)) {
            if (v == null || v === false) continue;
            if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
            else if (k === 'text') e.textContent = v;
            else if (k === 'html') e.innerHTML = v;
            else e.setAttribute(k, v === true ? '' : v);
        }
        (Array.isArray(boern) ? boern : [boern]).forEach(b => b != null && b !== false && e.append(b));
        return e;
    }

    // ---------- Stier i objekter ----------
    function hent(obj, sti) { return sti.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
    function saet(obj, sti, v) {
        const dele = sti.split('.');
        let o = obj;
        for (let i = 0; i < dele.length - 1; i++) {
            if (typeof o[dele[i]] !== 'object' || o[dele[i]] === null) o[dele[i]] = {};
            o = o[dele[i]];
        }
        const sidste = dele[dele.length - 1];
        if (v === '' || v === undefined || (typeof v === 'number' && isNaN(v))) delete o[sidste];
        else o[sidste] = v;
    }

    const gyldigUrl = u => { if (!u) return true; try { return ['http:', 'https:'].includes(new URL(u, location.href).protocol); } catch (e) { return false; } };

    // Vinter-paletten fra byggerne (clcode/fri)
    const VINTER = {
        primaer: '#2F5D8A', primaerMoerk: '#244A6E', is: '#BFD7EA', moerk: '#14202B',
        info: '#244A6E', medier: '#2F5D8A', projekter: '#14202B'
    };

    // ---------- Kladde / status ----------
    const SITE_URL = new URL('../', location.href).href;            // mappen med index.html og site.json
    const KLADDE_NOEGLE = 'skovapps-kladde:' + SITE_URL;

    function gemKladde() {
        if (!S.site) return;
        try {
            localStorage.setItem(KLADDE_NOEGLE, JSON.stringify({ site: S.site, tid: new Date().toISOString(), aendret }));
        } catch (e) { visStatus('Kunne ikke gemme kladde: ' + e.message); }
    }

    function markerAendret() {
        aendret = true;
        gemKladde();
        visStatus();
        titelOpdaterere.forEach(fn => fn());
        if (fane === 'projekter') byggFaner();   // antallet i fanen
    }

    function visStatus(tekst) {
        const s = $('status');
        if (tekst) { s.textContent = tekst; s.className = ''; return; }
        s.textContent = aendret ? 'Ikke gemt (kladde gemt i browseren)' : (S.site ? 'Alt er gemt' : '');
        s.className = aendret ? 'aendret' : '';
    }

    window.addEventListener('beforeunload', e => {
        if (aendret) { e.preventDefault(); e.returnValue = ''; }
    });

    // ---------- Indlæsning ----------
    async function hentJson(url) {
        const r = await fetch(url, { cache: 'no-cache' });
        if (!r.ok) throw new Error(url.split('/').pop() + ': HTTP ' + r.status);
        return r.json();
    }

    function saetData(site, kilde) {
        S.site = site || {};
        aendret = false;
        const omsat = migrerHtml(S.site);
        if (omsat) {
            aendret = true;
            kilde = `${omsat} tekstfelt(er) er omsat fra HTML til Markdown – tjek dem og gem.`;
            gemKladde();
        }
        visStatus(kilde);
        byggFaner();
        tegn();
    }

    function tilbydKladde() {
        let k = null;
        try { k = JSON.parse(localStorage.getItem(KLADDE_NOEGLE)); } catch (e) { }
        if (!k || !k.aendret || !k.site) return false;
        const tid = new Date(k.tid).toLocaleString('da-DK');
        if (!confirm(`Der findes en kladde med ugemte ændringer fra ${tid}.\n\nOK = fortsæt med kladden\nAnnuller = brug site.json fra serveren`)) return false;
        saetData(k.site, 'Kladde indlæst');
        aendret = true;
        visStatus();
        return true;
    }

    async function hentFraServer(spoerg = true) {
        if (spoerg && aendret && !confirm('Du har ugemte ændringer. Vil du hente site.json fra serveren alligevel?')) return;
        if (tilbydKladde()) return;
        try {
            saetData(await hentJson(SITE_URL + 'site.json'), 'Hentet fra server');
        } catch (e) {
            const besked = 'Kunne ikke hente site.json (' + e.message + '). Åbn filen fra din computer i stedet.';
            if (spoerg) alert(besked); else visStatus(besked);
        }
    }

    function aabnFil(ev) {
        const fil = ev.target.files[0];
        ev.target.value = '';
        if (!fil) return;
        if (aendret && !confirm('Du har ugemte ændringer. Vil du åbne en anden fil alligevel?')) return;
        fil.text().then(t => saetData(JSON.parse(t), 'Åbnet: ' + fil.name))
            .catch(e => alert('Filen kunne ikke læses som JSON: ' + e.message));
    }

    // ---------- Gem / forhåndsvis ----------
    function download(navn, data) {
        const blob = new Blob([JSON.stringify(data, null, 4) + '\n'], { type: 'application/json' });
        const a = el('a', { href: URL.createObjectURL(blob), download: navn });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }

    function gemSite() {
        if (!S.site) return;
        const fejl = ((S.site.projekter && S.site.projekter.punkter) || []).map(p => [p, projektFejl(p)]).filter(([, f]) => f);
        if (fejl.length && !confirm(`${fejl.length} projekt(er) har fejl, fx:\n\n` +
            fejl.slice(0, 5).map(([p, f]) => `• ${p.titel || '(uden titel)'}: ${f}`).join('\n') + '\n\nGem alligevel?')) return;
        const data = JSON.parse(JSON.stringify(S.site));
        migrerHtml(data);   // HTML skrevet direkte i et felt gemmes som Markdown
        download('site.json', data);
        aendret = false; gemKladde(); visStatus();
    }

    function forhaandsvis() {
        if (!S.site) return;
        gemKladde();
        window.open(SITE_URL + '?kladde', 'skovapps-vis');
    }

    // ---------- Felter ----------
    /**
     * Et redigerbart felt bundet til obj[sti].
     * type: text | textarea | html | url | billede | farve | tal | check | valg
     */
    function felt(obj, sti, label, type = 'text', opt = {}) {
        const vaerdi = hent(obj, sti);
        let input, ekstra = null;

        const opdater = v => { saet(obj, sti, v); if (opt.efter) opt.efter(v); markerAendret(); };

        switch (type) {
            case 'textarea': {
                input = el('textarea', { rows: opt.rows || null });
                input.value = vaerdi ?? '';
                input.addEventListener('input', () => opdater(input.value));
                break;
            }
            case 'markdown': {
                const ta = el('textarea', { class: 'md', rows: opt.rows || 6 });
                ta.value = vaerdi ?? '';
                const vis = el('div', { class: 'md-vis' });
                const tegnVis = () => {
                    vis.innerHTML = ta.value.trim() ? window.mguideMarkdown.tilHtml(ta.value) : '<em class="tom-tekst">(tom)</em>';
                };
                tegnVis();
                ta.addEventListener('input', () => { tegnVis(); opdater(ta.value); });
                input = el('div', { class: 'md-felt' }, [mdKnapper(ta), ta]);
                ekstra = el('div', {}, [
                    el('small', { class: 'md-hjaelp', html: '<code>**fed**</code> <code>*kursiv*</code> <code>[tekst](https://…)</code> <code>- punkt</code> <code>## Overskrift</code> <code>&gt; boks</code> · Tom linje = nyt afsnit' }),
                    el('div', { class: 'md-vis-titel', text: 'Sådan ser det ud:' }),
                    vis
                ]);
                break;
            }
            case 'farve': {
                const tekst = el('input', { type: 'text', placeholder: '#rrggbb' });
                const vaelger = el('input', { type: 'color', 'aria-label': label + ' (farvevælger)' });
                tekst.value = vaerdi || '';
                vaelger.value = /^#[0-9a-f]{6}$/i.test(vaerdi || '') ? vaerdi : '#000000';
                vaelger.addEventListener('input', () => { tekst.value = vaelger.value; opdater(vaelger.value); });
                tekst.addEventListener('input', () => {
                    if (/^#[0-9a-f]{6}$/i.test(tekst.value)) vaelger.value = tekst.value;
                    opdater(tekst.value.trim());
                });
                input = el('div', { class: 'farve' }, [vaelger, tekst]);
                break;
            }
            case 'tal': {
                input = el('input', { type: 'number', step: opt.step || 'any' });
                input.value = vaerdi ?? '';
                input.addEventListener('input', () => opdater(input.value === '' ? '' : Number(input.value)));
                break;
            }
            case 'check': {
                input = el('input', { type: 'checkbox' });
                input.checked = !!vaerdi;
                input.addEventListener('change', () => opdater(input.checked));
                return el('label', { class: 'felt check' + (opt.bred ? ' bred' : '') }, [input, el('span', { text: label })]);
            }
            case 'valg': {
                input = el('select');
                (opt.valg || []).forEach(([v, t]) => input.append(el('option', { value: v, text: t })));
                if (vaerdi != null && ![...input.options].some(o => o.value === vaerdi)) input.append(el('option', { value: vaerdi, text: vaerdi + ' (ukendt)' }));
                input.value = vaerdi ?? (opt.valg && opt.valg[0] ? opt.valg[0][0] : '');
                input.addEventListener('change', () => opdater(input.value));
                break;
            }
            default: { // text, url, billede
                input = el('input', { type: type === 'text' ? 'text' : 'url', placeholder: opt.placeholder || null, spellcheck: type === 'text' ? null : 'false' });
                input.value = vaerdi ?? '';
                if (type === 'billede') {
                    ekstra = el('img', { class: 'thumb', alt: '' });
                    const vis = () => { const ok = input.value && gyldigUrl(input.value); ekstra.style.display = ok ? '' : 'none'; if (ok) ekstra.src = input.value; };
                    ekstra.onerror = () => { ekstra.style.display = 'none'; };
                    input.addEventListener('change', vis); vis();
                }
                const tjek = () => input.classList.toggle('ugyldig', type !== 'text' && !gyldigUrl(input.value.trim()));
                input.addEventListener('input', () => { tjek(); opdater(input.value.trim() === '' ? '' : (type === 'text' ? input.value : input.value.trim())); });
                tjek();
            }
        }
        if (opt.data) Object.entries(opt.data).forEach(([k, v]) => input.dataset[k] = v);
        return el(type === 'markdown' ? 'div' : 'label', { class: 'felt' + (opt.bred || type === 'markdown' || type === 'textarea' ? ' bred' : '') }, [
            el('span', { text: label }), input, opt.hjaelp ? el('small', { text: opt.hjaelp }) : null, ekstra
        ]);
    }

    // ---------- Markdown-hjælp ----------
    function mdKnapper(ta) {
        const skift = (fn) => e => {
            e.preventDefault();
            const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
            const [ny, selA, selB] = fn(v.slice(0, a), v.slice(a, b), v.slice(b));
            ta.value = ny; ta.focus(); ta.setSelectionRange(selA, selB);
            ta.dispatchEvent(new Event('input'));
        };
        const omkrans = (pre, post, tom) => skift((foer, valgt, efter) => {
            const t = valgt || tom;
            return [foer + pre + t + post + efter, foer.length + pre.length, foer.length + pre.length + t.length];
        });
        const linjer = (praefiks) => skift((foer, valgt, efter) => {
            const start = foer.lastIndexOf('\n') + 1;
            const blok = foer.slice(start) + (valgt || '');
            const ny = blok.split('\n').map((l, i) => (typeof praefiks === 'function' ? praefiks(i) : praefiks) + l.replace(/^(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s?)/, '')).join('\n');
            const v = foer.slice(0, start) + ny + efter;
            return [v, start, start + ny.length];
        });
        const link = (billede) => skift((foer, valgt, efter) => {
            const url = (prompt(billede ? 'Adresse (URL) på billedet:' : 'Adresse (URL) til linket:', 'https://') || '').trim();
            if (!url || url === 'https://') return [foer + valgt + efter, foer.length, foer.length + valgt.length];
            const t = valgt || (billede ? 'Billedtekst' : 'linktekst');
            const md = (billede ? '!' : '') + '[' + t + '](' + url + ')';
            return [foer + md + efter, foer.length + (billede ? 2 : 1), foer.length + (billede ? 2 : 1) + t.length];
        });
        const knap = (tekst, titel, fn) => el('button', { type: 'button', class: 'lille', title: titel, 'aria-label': titel, html: tekst, onclick: fn });
        return el('div', { class: 'md-knapper' }, [
            knap('<b>B</b>', 'Fed', omkrans('**', '**', 'fed tekst')),
            knap('<i>K</i>', 'Kursiv', omkrans('*', '*', 'kursiv tekst')),
            knap('Overskrift', 'Overskrift', linjer('## ')),
            knap('• Punkter', 'Punktliste', linjer('- ')),
            knap('1. Numre', 'Nummereret liste', linjer(i => (i + 1) + '. ')),
            knap('❝ Boks', 'Fremhævet boks', linjer('> ')),
            knap('🔗 Link', 'Indsæt link', link(false)),
            knap('🖼 Billede', 'Indsæt billede', link(true))
        ]);
    }

    // Omsæt ældre HTML-indhold til Markdown
    function htmlTilMd(html) {
        const doc = new DOMParser().parseFromString(String(html), 'text/html');
        const BLOK = /^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|HR|SECTION|TABLE)$/;
        const inl = n => {
            if (n.nodeType === 3) return n.textContent.replace(/\s+/g, ' ');
            if (n.nodeType !== 1) return '';
            const indre = () => [...n.childNodes].map(inl).join('');
            switch (n.tagName) {
                case 'STRONG': case 'B': { const t = indre().trim(); return t ? '**' + t + '**' : ''; }
                case 'EM': case 'I': { const t = indre().trim(); return t ? '*' + t + '*' : ''; }
                case 'CODE': return '`' + n.textContent + '`';
                case 'BR': return '\n';
                case 'A': return '[' + indre().trim() + '](' + (n.getAttribute('href') || '') + ')';
                case 'IMG': return '![' + (n.getAttribute('alt') || '') + '](' + (n.getAttribute('src') || '') + ')';
                default: return indre();
            }
        };
        const blokke = parent => {
            const ud = []; let buf = '';
            const flush = () => { const t = buf.replace(/[ \t]*\n[ \t]*/g, '\n').trim(); if (t) ud.push(t); buf = ''; };
            [...parent.childNodes].forEach(n => {
                if (n.nodeType !== 1 || !BLOK.test(n.tagName)) { buf += inl(n); return; }
                flush();
                const t = n.tagName;
                if (/^H[1-6]$/.test(t)) ud.push('#'.repeat(+t[1]) + ' ' + inl(n).trim());
                else if (t === 'HR') ud.push('---');
                else if (t === 'UL' || t === 'OL') ud.push([...n.children].filter(li => li.tagName === 'LI')
                    .map((li, i) => (t === 'OL' ? (i + 1) + '. ' : '- ') + inl(li).trim().replace(/\n/g, '\n  ')).join('\n'));
                else if (t === 'BLOCKQUOTE' || (t === 'DIV' && n.classList.contains('boks')))
                    ud.push(blokke(n).split('\n').map(l => l ? '> ' + l : '>').join('\n'));
                else if (t === 'DIV' || t === 'SECTION') { const indre = blokke(n); if (indre) ud.push(indre); }
                else { const p = inl(n).replace(/[ \t]*\n[ \t]*/g, '\n').trim(); if (p) ud.push(p); }
            });
            flush();
            return ud.join('\n\n');
        };
        return blokke(doc.body).replace(/\n{3,}/g, '\n\n').trim();
    }

    // Find felter med ældre HTML og omsæt dem. Returnerer antal omsatte felter.
    function migrerHtml(G) {
        let n = 0;
        const tjek = (obj, k) => { if (obj && typeof obj[k] === 'string' && window.mguideMarkdown.erHtml(obj[k])) { obj[k] = htmlTilMd(obj[k]); n++; } };
        tjek(G.projekter, 'intro');
        ((G.projekter && G.projekter.punkter) || []).forEach(p => tjek(p, 'beskrivelse'));
        (G.sider || []).forEach(sd => tjek(sd, 'indhold'));
        return n;
    }

    const sektion = (titel, hjaelp, boern) => el('section', { class: 'sektion' }, [
        el('h2', { text: titel }), hjaelp ? el('p', { class: 'hjaelp', text: hjaelp }) : null, ...boern
    ]);
    const felter = boern => el('div', { class: 'felter' }, boern);

    // ---------- Lister ----------
    function liste(arr, { titel, advarsel, indhold, ny, nyTekst, onAaben, filter }) {
        if (!aabne.has(arr)) aabne.set(arr, new Set());
        const aaben = aabne.get(arr);
        const wrap = el('div', { class: 'liste' });

        arr.forEach((item, i) => {
            if (filter && !filter(item)) return;
            const erAaben = aaben.has(i);
            const titelEl = el('span', { class: 'titel' });
            const advEl = el('span', { class: 'advarsel' });
            const opd = () => {
                titelEl.innerHTML = '';
                titelEl.append(titel(item, i) || el('em', { text: '(uden titel)' }));
                advEl.textContent = advarsel ? (advarsel(item, i) || '') : '';
            };
            opd(); titelOpdaterere.push(opd);

            const flyt = (d, e) => {
                e.stopPropagation();
                const j = i + d; if (j < 0 || j >= arr.length) return;
                [arr[i], arr[j]] = [arr[j], arr[i]];
                aaben.clear(); if (erAaben) aaben.add(j);
                if (onAaben && erAaben) onAaben(j);
                markerAendret(); tegn();
            };
            const top = el('div', {
                class: 'element-top', role: 'button', tabindex: '0', 'aria-expanded': String(erAaben),
                onclick: () => { erAaben ? aaben.delete(i) : aaben.add(i); if (onAaben) onAaben(erAaben ? -1 : i); tegn(); },
                onkeydown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.currentTarget.click(); } }
            }, [
                el('span', { text: erAaben ? '▾' : '▸', 'aria-hidden': 'true' }), titelEl, advEl,
                el('button', { class: 'lille', title: 'Flyt op', 'aria-label': 'Flyt op', text: '↑', disabled: i === 0, onclick: e => flyt(-1, e) }),
                el('button', { class: 'lille', title: 'Flyt ned', 'aria-label': 'Flyt ned', text: '↓', disabled: i === arr.length - 1, onclick: e => flyt(1, e) }),
                el('button', {
                    class: 'lille fare', text: 'Slet', onclick: e => {
                        e.stopPropagation();
                        if (!confirm('Slet "' + (titelEl.textContent || 'element') + '"?')) return;
                        arr.splice(i, 1); aaben.clear(); if (onAaben) onAaben(-1);
                        markerAendret(); tegn();
                    }
                })
            ]);
            wrap.append(el('div', { class: 'element' + (erAaben ? ' aktiv' : '') }, [top, erAaben ? el('div', { class: 'element-krop' }, indhold(item, i)) : null]));
        });

        const bund = el('div', { class: 'liste-bund' }, [
            el('button', {
                text: nyTekst || '+ Tilføj', onclick: () => {
                    arr.push(ny()); aaben.clear(); aaben.add(arr.length - 1);
                    if (onAaben) onAaben(arr.length - 1);
                    markerAendret(); tegn();
                }
            })
        ]);
        return el('div', {}, [wrap, bund]);
    }
    // ---------- Faner ----------
    const FANER = [
        ['generelt', 'Generelt'], ['forside', 'Forside'], ['projekter', 'Projekter'],
        ['menu', 'Menu & sider'], ['medier', 'Lyd & Galleri']
    ];
    const RESERVEREDE = ['projekter', 'medier', 'link', 'kladde'];

    function byggFaner() {
        const antal = S.site && S.site.projekter && S.site.projekter.punkter ? S.site.projekter.punkter.length : 0;
        $('faner').replaceChildren(...FANER.map(([id, navn]) => el('button', {
            role: 'tab', 'aria-selected': String(id === fane), text: navn + (id === 'projekter' && S.site ? ` (${antal})` : ''),
            onclick: () => { fane = id; byggFaner(); tegn(); }
        })));
    }

    function tegn() {
        titelOpdaterere = [];
        if (!S.site) return;
        const G = S.site;
        const ind = $('indhold');
        const scroll = window.scrollY;
        ind.replaceChildren(...(TEGN[fane] || (() => []))(G));
        window.scrollTo(0, scroll);
    }

    // Mål, som et menupunkt eller genvejskortet kan åbne
    const maal = G => [['projekter', 'Projekterne (ruller ned)'], ['medier', 'Lyd & Galleri'],
        ...(G.sider || []).filter(s => s.id).map(s => [s.id, 'Side: ' + (s.titel || s.id)])];

    function projektFejl(p) {
        if (!p.titel) return 'Mangler titel';
        if (!p.url) return 'Mangler link til projektets side';
        if (!gyldigUrl(p.url)) return 'Ugyldigt link';
        if (!gyldigUrl(p.billede)) return 'Ugyldigt billede-link';
        return '';
    }

    // "Hjem-knap tilbage hertil" er slået til, når feltet mangler
    function hjemFelt(p) {
        const input = el('input', { type: 'checkbox' });
        input.checked = p.hjem !== false;
        input.addEventListener('change', () => { if (input.checked) delete p.hjem; else p.hjem = false; markerAendret(); });
        return el('label', { class: 'felt check bred' }, [input, el('span', { text: 'Hjem-knappen på projektets side fører tilbage hertil (sider på samme webhotel)' })]);
    }

    const TEGN = {
        generelt: G => [
            sektion('Navn og logo', null, [felter([
                felt(G, 'navn', 'Sitets navn'),
                felt(G, 'sideTitel', 'Titel i browserfanen'),
                felt(G, 'beskrivelse', 'Kort beskrivelse (til søgemaskiner)', 'textarea', { rows: 2 }),
                felt(G, 'logo.bogstav', 'Logo-bogstav', 'text', { hjaelp: 'Ét bogstav i den farvede firkant' }),
                felt(G, 'logo.tekst', 'Logo-tekst', 'text', { hjaelp: 'Fx "skovapps"' }),
                felt(G, 'logo.fremhaevet', 'Logo, fremhævet del', 'text', { hjaelp: 'Vises i accentfarven, fx ".dk"' })
            ])]),
            sektion('Farver', 'Standard er paletten "Vinter" fra byggerne. Mørk tilstand følger den besøgendes egen indstilling.', [
                felter([
                    felt(G, 'farver.primaer', 'Accent (knapper, links)', 'farve'),
                    felt(G, 'farver.primaerMoerk', 'Accent, mørk (hover, hero)', 'farve'),
                    felt(G, 'farver.is', 'Lys accent (fremhævet ord i hero, +)', 'farve'),
                    felt(G, 'farver.moerk', 'Mørk (overskrifter, mobilmenu)', 'farve'),
                    felt(G, 'farver.projekter', 'Baggrund bag projekterne', 'farve'),
                    felt(G, 'farver.info', 'Tekstsider (Om, Kontakt)', 'farve'),
                    felt(G, 'farver.medier', 'Lyd & Galleri', 'farve')
                ]),
                el('div', { class: 'liste-bund' }, el('button', {
                    type: 'button', text: 'Brug Vinter-paletten', onclick: () => {
                        if (!confirm('Sæt alle farver til paletten "Vinter"?')) return;
                        G.farver = Object.assign({}, VINTER); markerAendret(); tegn();
                    }
                }))
            ]),
            sektion('Footer', null, [felter([
                felt(G, 'footer.linje1', 'Linje 1'),
                felt(G, 'footer.linje2', 'Linje 2')
            ])])
        ],

        forside: G => [
            sektion('Topbillede (hero)', 'Uden billede vises en blå Vinter-baggrund.', [felter([
                felt(G, 'hero.billede', 'Baggrundsbillede (URL, valgfri)', 'billede', { bred: true }),
                felt(G, 'hero.overskrift', 'Overskrift, linje 1'),
                felt(G, 'hero.fremhaevet', 'Overskrift, linje 2 (fremhævet)'),
                felt(G, 'hero.tekst', 'Indledning', 'textarea', { rows: 3 })
            ])]),
            sektion('Genvejskort (valgfrit)', 'Et tredje kort ved siden af Projekter og Lyd & Galleri, fx til "Om mig". Lad titlen være tom for at skjule det.', [felter([
                felt(G, 'genvej.titel', 'Titel'),
                felt(G, 'genvej.knap', 'Knaptekst'),
                felt(G, 'genvej.aabn', 'Åbner', 'valg', { valg: maal(G).filter(([v]) => v !== 'projekter') }),
                felt(G, 'genvej.tekst', 'Tekst', 'textarea', { rows: 2 })
            ])])
        ],

        projekter: G => {
            G.projekter = G.projekter || {}; G.projekter.punkter = G.projekter.punkter || [];
            const n = G.projekter.punkter.length;
            return [
                sektion('Projekter-kortet øverst på forsiden', null, [felter([
                    felt(G, 'projekter.titel', 'Titel'), felt(G, 'projekter.knap', 'Knaptekst'),
                    felt(G, 'projekter.tekst', 'Tekst', 'textarea', { rows: 2 })
                ])]),
                sektion('Projekt-sektionen', null, [felter([
                    felt(G, 'projekter.sektionsTitel', 'Overskrift', 'text', { placeholder: 'Mine projekter' }),
                    felt(G, 'projekter.intro', 'Intro under overskriften (valgfri)', 'markdown', { rows: 2 })
                ])]),
                sektion('Projekterne',
                    'Alle vises på forsiden i denne rækkefølge – 4 til 8 er passende. Linket peger normalt på en side lavet i Sidebyggeren ' +
                    '(eller Album, Mediekort …) og lagt i mappen projekter/ på webhotellet, fx projekter/mit-projekt.html.' +
                    (n && (n < 4 || n > 8) ? ` Lige nu er der ${n}.` : ''),
                    [liste(G.projekter.punkter, {
                        titel: p => p.titel || '',
                        advarsel: p => projektFejl(p),
                        indhold: p => felter([
                            felt(p, 'titel', 'Titel'),
                            felt(p, 'undertitel', 'Undertitel (valgfri)', 'text', { hjaelp: 'Vises under titlen, også når flisen er lukket' }),
                            felt(p, 'url', 'Link til projektets side', 'url', { bred: true, placeholder: 'projekter/mit-projekt.html eller https://…' }),
                            felt(p, 'billede', 'Billede (URL, valgfri)', 'billede', { bred: true }),
                            felt(p, 'billedtekst', 'Billedets alt-tekst (til skærmlæsere)'),
                            felt(p, 'knap', 'Knaptekst (valgfri)', 'text', { placeholder: 'Gå til projektet' }),
                            felt(p, 'beskrivelse', 'Beskrivelse (vises, når flisen er foldet ud)', 'markdown', { rows: 5 }),
                            felt(p, 'nyFane', 'Åbn i ny fane', 'check'),
                            hjemFelt(p)
                        ]),
                        ny: () => ({ titel: 'Nyt projekt', beskrivelse: '', url: 'projekter/' }),
                        nyTekst: '+ Tilføj projekt'
                    })])
            ];
        },

        menu: G => {
            G.menu = G.menu || []; G.sider = G.sider || [];
            return [
                sektion('Menupunkter', 'Vises i toppen af forsiden og i mobilmenuen.', [liste(G.menu, {
                    titel: m => m.tekst ? `${m.tekst} → ${m.aabn || '?'}` : '',
                    indhold: m => felter([felt(m, 'tekst', 'Tekst'), felt(m, 'aabn', 'Åbner', 'valg', { valg: maal(G) })]),
                    ny: () => ({ tekst: 'Nyt punkt', aabn: 'projekter' }), nyTekst: '+ Tilføj menupunkt'
                })]),
                sektion('Tekstsider', 'Sider som "Om mig" og "Kontakt". Id bruges i menuen og i direkte links (fx …/#om).', [liste(G.sider, {
                    titel: s => s.titel ? `${s.titel}` : '',
                    advarsel: (s, i) => !/^[\w-]+$/.test(s.id || '') ? 'Ugyldigt id' :
                        G.sider.findIndex(x => x.id === s.id) !== i ? 'Id bruges to gange' :
                        RESERVEREDE.includes(s.id) ? 'Id er reserveret' : '',
                    indhold: s => felter([
                        felt(s, 'id', 'Id', 'text', { hjaelp: 'Kun bogstaver, tal, - og _' }),
                        felt(s, 'titel', 'Titel'),
                        felt(s, 'indhold', 'Indhold', 'markdown', { rows: 10 })
                    ]),
                    ny: () => ({ id: 'side' + (G.sider.length + 1), titel: 'Ny side', indhold: '## Overskrift\n\nTekst.' }),
                    nyTekst: '+ Tilføj side'
                })])
            ];
        },

        medier: G => {
            G.medier = G.medier || {}; G.medier.links = G.medier.links || [];
            return [
                sektion('Lyd & Galleri-kortet', null, [felter([
                    felt(G, 'medier.titel', 'Titel'), felt(G, 'medier.knap', 'Knaptekst'),
                    felt(G, 'medier.vinduesTitel', 'Vinduets titel'),
                    felt(G, 'medier.tekst', 'Tekst', 'textarea', { rows: 2 })
                ])]),
                sektion('Links', 'Fx et galleri eller en singlefile.html med lydfortællinger. "Åbn i ny fane" fra: vises i et vindue inde på siden (kræver at siden tillader det – sider på dit eget webhotel virker).', [liste(G.medier.links, {
                    titel: l => l.titel ? `${l.titel}` : '',
                    advarsel: l => !l.url ? 'Mangler URL' : !gyldigUrl(l.url) ? 'Ugyldig URL' : '',
                    indhold: l => felter([
                        felt(l, 'titel', 'Titel'),
                        felt(l, 'type', 'Ikon', 'valg', { valg: [['galleri', 'Galleri'], ['lyd', 'Lyd'], ['video', 'Video'], ['link', 'Link']] }),
                        felt(l, 'url', 'URL', 'url', { bred: true }),
                        felt(l, 'tekst', 'Tekst', 'textarea', { rows: 2 }),
                        felt(l, 'knap', 'Knaptekst (valgfri)'),
                        felt(l, 'farve', 'Farve (valgfri)', 'farve'),
                        felt(l, 'nyFane', 'Åbn i ny fane', 'check')
                    ]),
                    ny: () => ({ type: 'link', titel: 'Nyt link', tekst: '', url: '', nyFane: false }), nyTekst: '+ Tilføj link'
                })])
            ];
        }
    };

    // ---------- Start ----------
    $('hent').addEventListener('click', () => hentFraServer(true));
    $('fil').addEventListener('change', aabnFil);
    $('gem').addEventListener('click', gemSite);
    $('vis').addEventListener('click', forhaandsvis);
    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); gemSite(); }
    });

    hentFraServer(false);
})();
