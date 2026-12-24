"""Writes js/samples.js: sample recordings in the shape of the app's transcript.json.

Usage: make_samples.py TEXTS_DIR OUT_FILE
TEXTS_DIR holds public-domain Project Gutenberg texts. Phrase times are simulated from text length;
the two planning calls and the voice notes are invented. Nothing here comes from a real recording.
"""
import json, random, re, sys
from pathlib import Path

texts, out = Path(sys.argv[1]), Path(sys.argv[2])


def body(name, start, end, nth=0):
    raw = (texts / name).read_text(encoding="utf-8-sig").replace("\r", "")
    i = [m.start() for m in re.finditer(re.escape(start), raw)][nth]
    j = raw.index(end, i + len(start))
    return raw[i:j]


def paragraphs(raw):
    raw = re.sub(r"\[[^\]]*\]", "", raw).replace("_", "")
    return [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n\s*\n", raw) if p.strip()]


def phrases(par):
    """Sentences, then long sentences at commas, close to Whisper's own phrase length."""
    res = []
    for s in re.split(r"(?<=[.!?…])[”»\"’)]*\s+(?=[“«\"‘¿¡—A-ZÁÉÍÓÚÄÖÜ])", par):
        while len(s) > 105:
            cut = max(s.rfind(c, 35, 95) for c in (",", ";", ":", "—"))
            if cut < 0:
                cut = s.rfind(" ", 35, 90)
            res.append(s[: cut + 1].strip())
            s = s[cut + 1 :].strip()
        if s:
            res.append(s)
    return res


def timed(groups, seed, cps=16.0):
    """groups: list of paragraphs, each a list of (speaker, text)."""
    r = random.Random(seed)
    t, pace, segs = 0.6, 1.0, []
    for g in groups:
        for n, (spk, text) in enumerate(g):
            pace = min(1.5, max(0.62, pace + r.uniform(-0.2, 0.2) + (1 - pace) * 0.2))
            d = max(0.7, len(text) / (cps * pace))
            segs.append([round(t * 1000), round((t + d) * 1000), text, spk])
            t += d + (r.uniform(0.25, 0.9) if re.search(r"[.!?…]”?$", text) else r.uniform(0.0, 0.12))
        t += r.choice([0.8, 1.1, 1.6, 2.2, 2.8]) + (r.uniform(3.5, 6) if r.random() < 0.07 else 0)
    return segs


def reading(raw, seed, limit, cps=16.0):
    groups, total = [], 0
    for p in paragraphs(raw):
        ph = phrases(p)
        groups.append([(None, x) for x in ph])
        total += len(ph)
        if total > limit:
            break
    return timed(groups, seed, cps)


# --- A Mad Tea-Party, five voices -------------------------------------------------------------
NAMES = [("Hatter", 2), ("March Hare", 3), ("Dormouse", 4), ("Alice", 1)]


def tea_party(limit):
    raw = body("alice.txt", "There was a table set out under a tree", "CHAPTER VIII.")
    groups, prev, last, total = [], 1, [1, 2], 0
    for p in paragraphs(raw):
        g = []
        parts = [x for x in re.split(r"(“[^”]*”?)", p) if x.strip()]
        outside = " ".join(x for x in parts if not x.startswith("“"))
        who = None
        m = re.search(r"(?:said|asked|remarked|added|repeated|replied|interrupted|went on|exclaimed|cried|sighed|thought|began|continued|pleaded|ventured)[^.;:]*?(Hatter|March Hare|Dormouse|Alice)|(Hatter|March Hare|Dormouse|Alice)[^.;:]{0,30}?(?:said|asked|remarked|added|repeated|replied|interrupted|went on|exclaimed|cried|sighed|thought|began|continued|pleaded|ventured)", outside)
        if m:
            who = dict(NAMES)[m.group(1) or m.group(2)]
        elif parts and parts[0].startswith("“"):
            who = last[0] if last[1] == prev else last[1]
        for x in parts:
            spk = who if x.startswith("“") and who else 0
            for y in phrases(x.strip()):
                if len(y) < 3:
                    continue
                if len(y) < 14 and g and g[-1][0] == spk:
                    g[-1] = (spk, g[-1][1] + " " + y)
                else:
                    g.append((spk, y))
        if who and who != prev:
            last, prev = [prev, who], who
        groups.append(g)
        total += len(g)
        if total > limit:
            break
    return timed(groups, 7, 15.5)


# --- Written for the prototype ----------------------------------------------------------------
M, O = 0, 1
CALL = [
    [(M, "Okay, I think we're both here. Can you hear me?", "Certo, acho que já estamos os dois aqui. Está me ouvindo?"),
     (M, "Good. So, the open-air cinema.", "Ótimo. Então, o cinema ao ar livre."),
     (M, "I want to leave this call with a date and a list of who does what.", "Quero sair desta ligação com uma data e uma lista de quem faz o quê.")],
    [(O, "Same. I'll start with the field, because that decides everything else.", "Eu também. Começo pelo campo, porque ele decide todo o resto."),
     (O, "The school said yes, but only for two Saturdays.", "A escola disse sim, mas só para dois sábados."),
     (O, "The twelfth and the twenty-sixth.", "Dia doze e dia vinte e seis.")],
    [(M, "And which one is better for the screen?", "E qual é melhor para a tela?")],
    [(O, "The twenty-sixth. The screen is rented out on the twelfth.", "Dia vinte e seis. A tela já está alugada no dia doze."),
     (O, "They can hold it for us until Thursday, no deposit.", "Eles seguram para nós até quinta, sem sinal.")],
    [(M, "Then it's the twenty-sixth. Let's not go around in circles.", "Então é dia vinte e seis. Não vamos ficar dando voltas."),
     (M, "What time does it get dark enough?", "A que horas fica escuro o bastante?")],
    [(O, "I went there yesterday with the projector to check.", "Fui lá ontem com o projetor para conferir."),
     (O, "At half past seven you can see the picture but the colours are washed out.", "Às sete e meia dá para ver a imagem, mas as cores ficam lavadas."),
     (O, "At eight it's fine. At ten past eight it's beautiful.", "Às oito já está bom. Às oito e dez fica lindo.")],
    [(M, "So doors at seven, food first, film at ten past eight.", "Então abrimos às sete, comida primeiro, filme às oito e dez."),
     (M, "How many people can the field take?", "Quantas pessoas cabem no campo?")],
    [(O, "The school's limit is two hundred.", "O limite da escola é duzentas."),
     (O, "I'd stop at a hundred and fifty so there's room to walk between the blankets.", "Eu pararia em cento e cinquenta, para dar espaço de andar entre as cangas.")],
    [(M, "A hundred and fifty. I like that.", "Cento e cinquenta. Gostei."),
     (M, "Do we sell tickets or leave a box at the gate?", "Vendemos ingresso ou deixamos uma caixa na entrada?")],
    [(O, "Free tickets, but you have to reserve one.", "Ingresso grátis, mas é preciso reservar."),
     (O, "Otherwise three hundred people show up and we have to send half of them home.", "Senão aparecem trezentas pessoas e temos que mandar metade embora.")],
    [(M, "Right. And a box for donations next to the popcorn.", "Isso. E uma caixa de doações ao lado da pipoca."),
     (M, "Did you find out about the film rights?", "Você descobriu a questão dos direitos do filme?")],
    [(O, "Yes, and this is the part I was worried about.", "Sim, e era essa a parte que me preocupava."),
     (O, "For an outdoor screening it's a flat fee, one hundred and eighty.", "Para exibição ao ar livre é uma taxa fixa, cento e oitenta."),
     (O, "They need the date and the number of seats ten days before.", "Eles precisam da data e do número de lugares dez dias antes.")],
    [(M, "Ten days before is the sixteenth.", "Dez dias antes é dia dezesseis."),
     (M, "I'll send that form tomorrow so we don't forget it.", "Mando esse formulário amanhã para a gente não esquecer.")],
    [(O, "Perfect. What if it rains?", "Perfeito. E se chover?")],
    [(M, "The sports hall. It's ugly, but it's dry.", "O ginásio. É feio, mas é seco."),
     (M, "We decide at noon on the day and send one message to everyone.", "Decidimos ao meio-dia no próprio dia e mandamos uma mensagem para todos.")],
    [(O, "Can the hall take a hundred and fifty?", "Cabem cento e cinquenta no ginásio?")],
    [(M, "I don't know. I'll ask the school when I confirm the date.", "Não sei. Pergunto para a escola quando confirmar a data.")],
    [(O, "Okay. I can do the screen, the projector and the sound.", "Certo. Eu cuido da tela, do projetor e do som."),
     (O, "I also need two people to help me carry things at five.", "Também preciso de duas pessoas para me ajudar a carregar as coisas às cinco.")],
    [(M, "My brother will come. I'll find one more.", "Meu irmão vem. Eu acho mais uma pessoa."),
     (M, "I take the school, the rights, the reservations and the food.", "Eu fico com a escola, os direitos, as reservas e a comida.")],
    [(O, "That's more than me. Give me the reservations.", "Isso é mais do que eu. Me dá as reservas.")],
    [(M, "Deal. Have you ever done a reservations page?", "Fechado. Você já fez uma página de reservas?")],
    [(O, "No, but how hard can it be?", "Não, mas será que é tão difícil?")],
    [(M, "Famous last words. Let's talk again on Thursday.", "Famosas últimas palavras. A gente se fala de novo na quinta.")],
]
NOTE_ANA = [
    [("Oi! Tudo bem? Estou gravando porque estou andando e não consigo digitar.", "Hi! How are you? I'm recording because I'm walking and can't type."),
     ("É sobre sábado.", "It's about Saturday.")],
    [("O almoço mudou de lugar, agora é na casa da minha avó.", "Lunch has moved, it's at my grandmother's house now."),
     ("Mesmo horário, meio-dia e meia.", "Same time, half past twelve."),
     ("Você consegue levar aquela mesa dobrável?", "Can you bring that folding table?")],
    [("Se não couber no carro, me avisa até sexta que eu peço a do vizinho.", "If it doesn't fit in the car, tell me by Friday and I'll ask for the neighbour's."),
     ("Ah, e a Lúcia não come camarão, então pensei em fazer duas opções.", "Oh, and Lúcia doesn't eat prawns, so I thought of making two options."),
     ("O que você acha?", "What do you think?")],
    [("Depois me liga. Beijo!", "Call me later. Kisses!")],
]
NOTE_NAME = [["Uma ideia rápida, antes que eu esqueça."],
             ["E se o projeto se chamasse só Varal?", "Curto, fácil de falar, e todo mundo já sabe o que é."],
             ["Amanhã eu vejo se já existe."]]


GETTYSBURG = [
    "Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal.",
    "Now we are engaged in a great civil war, testing whether that nation, or any nation so conceived and so dedicated, can long endure. We are met on a great battle-field of that war. We have come to dedicate a portion of that field, as a final resting place for those who here gave their lives that that nation might live. It is altogether fitting and proper that we should do this.",
    "But, in a larger sense, we can not dedicate, we can not consecrate, we can not hallow this ground. The brave men, living and dead, who struggled here, have consecrated it, far above our poor power to add or detract. The world will little note, nor long remember what we say here, but it can never forget what they did here.",
    "It is for us the living, rather, to be dedicated here to the unfinished work which they who fought here have thus far so nobly advanced. It is rather for us to be here dedicated to the great task remaining before us, that from these honored dead we take increased devotion to that cause for which they gave the last full measure of devotion, that we here highly resolve that these dead shall not have died in vain, that this nation, under God, shall have a new birth of freedom, and that government of the people, by the people, for the people, shall not perish from the earth.",
]


def main():
    r = []
    call = timed([[(s, a) for s, a, _ in g] for g in CALL], 3, 14.5)
    r.append(dict(id="cinema", title="Open-air cinema, planning call", file="cinema-call.m4a", lang="en", tags=["Projects"],
                  when="2 hours ago", date="23 Dec 2026, 14:12", voices=["Marta", "Owen"], pal="pine", segs=call,
                  tr={"Portuguese": [p for g in CALL for _, _, p in g]}))
    r.append(dict(id="tea", title="A Mad Tea-Party, read aloud", file="alice-ch7.mp3", lang="en", tags=["Study"], when="Yesterday",
                  date="22 Dec 2026, 21:40", voices=["Narrator", "Alice", "The Hatter", "The March Hare", "The Dormouse"], pal="night", segs=tea_party(250)))
    note = timed([[(None, a) for a, _ in g] for g in NOTE_ANA], 5, 17)
    r.append(dict(id="ana", title="Recado da Ana sobre sábado", file="ana-sabado.ogg", lang="pt", tags=["Voice notes"], when="Yesterday",
                  date="22 Dec 2026, 18:03", voices=[], pal="butter", segs=note, tr={"English": [b for g in NOTE_ANA for _, b in g]}))
    r.append(dict(id="lighthouse", title="The last lighthouse keepers", file="youtube.com/watch", lang="auto", tags=["Study"], when="2 days ago",
                  date="21 Dec 2026, 09:20", voices=[], pal="sky", segs=[], failed="yt-dlp could not download the audio: this video is private."))
    v = body("verwandlung.txt", "Als Gregor Samsa eines Morgens", "\nII.")
    r.append(dict(id="kafka", title="Die Verwandlung, erster Teil", file="verwandlung-1.mp3", lang="de", tags=["Study"], when="3 days ago",
                  date="20 Dec 2026, 20:15", voices=[], pal="plum", segs=reading(v, 11, 170, 15)))
    c = body("casmurro.txt", "Uma noite destas, vindo da cidade", "\nIII\n") if "\nIII\n" in (texts / "casmurro.txt").read_text(encoding="utf-8-sig").replace("\r", "") else body("casmurro.txt", "Uma noite destas, vindo da cidade", "A denuncia")
    r.append(dict(id="casmurro", title="Dom Casmurro, do título e do livro", file="casmurro-01.mp3", lang="pt", tags=["Study"], when="5 days ago",
                  date="18 Dec 2026, 22:02", voices=[], pal="lilac", segs=reading(c, 13, 110, 16)))
    r.append(dict(id="varal", title="Ideia para o nome", file="ideia-nome.ogg", lang="pt", tags=["Voice notes", "Projects"], when="6 days ago",
                  date="17 Dec 2026, 08:47", voices=[], pal="moss", segs=timed([[(None, a) for a in g] for g in NOTE_NAME], 9, 16)))
    q = body("quijote.txt", "En un lugar de la Mancha, de cuyo nombre", "Capítulo II")
    r.append(dict(id="quijote", title="Don Quijote, capítulo primero", file="quijote-01.mp3", lang="es", tags=["Study"], when="8 days ago",
                  date="15 Dec 2026, 19:30", voices=[], pal="sky", segs=reading(q, 17, 200, 17)))
    m = body("moby.txt", "Call me Ishmael.", "CHAPTER 2.")
    r.append(dict(id="moby", title="Moby-Dick, chapter one", file="moby-01.mp3", lang="en", tags=[], when="12 days ago",
                  date="11 Dec 2026, 07:55", voices=[], pal="plum", segs=reading(m, 19, 260, 16), noaudio=True))
    s = body("sherlock.txt", "To Sherlock Holmes she is always", "\nII.")
    r.append(dict(id="holmes", title="A Scandal in Bohemia, part one", file="holmes-1.mp3", lang="en", tags=["Study"], when="14 days ago",
                  date="9 Dec 2026, 21:10", voices=[], pal="butter", segs=reading(s, 23, 330, 17)))
    r.append(dict(id="gettysburg", title="Gettysburg Address, reading", file="gettysburg.mp3", lang="en", tags=[], when="Just now",
                  date="23 Dec 2026, 16:30", voices=[], pal="moss", incoming=True, segs=timed([[(None, y) for y in phrases(p)] for p in GETTYSBURG], 29, 13)))
    for x in r:
        n = len(x["segs"])
        print(f'{x["id"]:10} {n:4} phrases {(x["segs"][-1][1] / 6e4 if n else 0):5.1f} min  questions {sum("?" in y[2] for y in x["segs"])}')
    out.write_text("// Generated by tools/make_samples.py. Do not edit.\nwindow.SAMPLES=" + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")


main()
