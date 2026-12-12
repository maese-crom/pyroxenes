#!/usr/bin/env python3
"""
Genera el chat de ejemplo de la demo (public/demo/): un export de WhatsApp
inventado de principio a fin, en español y en inglés.

- Fotos, foto de perfil y sticker: dibujados aquí con Pillow (nada de fotos reales).
- Notas de voz: voces sintéticas de macOS (`say`) codificadas en Opus con ffmpeg.
- Receta: PDF de dos páginas dibujado aquí.

Uso (macOS, con ffmpeg y Pillow instalados):
    python3 scripts/demo/make_demo.py
"""

from __future__ import annotations

import io
import math
import random
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "demo"
FONTS = Path("/System/Library/Fonts/Supplemental")
# Fecha fija dentro del zip para que el resultado sea idéntico en cada ejecución.
ZIP_DATE = (2025, 11, 16, 21, 20, 0)

# ---------------------------------------------------------------- imágenes


def gradient(w: int, h: int, stops: list[tuple[float, tuple[int, int, int]]]) -> np.ndarray:
    """Degradado vertical con varias paradas (0 = arriba, 1 = abajo)."""
    ys = np.linspace(0, 1, h)
    out = np.zeros((h, w, 3))
    pos = [p for p, _ in stops]
    for c in range(3):
        col = np.interp(ys, pos, [rgb[c] for _, rgb in stops])
        out[:, :, c] = col[:, None]
    return out


def ridge(w: int, rng: random.Random, base: float, rough: float) -> np.ndarray:
    """Perfil de montaña por desplazamiento del punto medio."""
    n = 1
    while n < w:
        n *= 2
    pts = np.zeros(n + 1)
    pts[0], pts[-1] = rng.uniform(-1, 1), rng.uniform(-1, 1)
    step, amp = n, 1.0
    while step > 1:
        half = step // 2
        for i in range(half, n, step):
            pts[i] = (pts[i - half] + pts[i + half]) / 2 + rng.uniform(-amp, amp)
        step, amp = half, amp * rough
    xs = np.linspace(0, n, w)
    return base + np.interp(xs, np.arange(n + 1), pts)


def landscape(seed: int, w: int, h: int, mood: str) -> Image.Image:
    rng = random.Random(seed)
    skies = {
        "sunset": [(0, (40, 52, 110)), (0.45, (214, 110, 92)), (0.7, (250, 190, 120)), (1, (255, 214, 150))],
        "morning": [(0, (92, 150, 214)), (0.6, (176, 210, 236)), (1, (236, 240, 232))],
        "noon": [(0, (58, 120, 200)), (0.7, (140, 190, 235)), (1, (205, 228, 242))],
        "dusk": [(0, (24, 28, 70)), (0.5, (120, 70, 120)), (0.8, (236, 132, 98)), (1, (250, 186, 120))],
        "night": [(0, (8, 12, 30)), (0.7, (24, 38, 78)), (1, (52, 66, 110))],
    }
    sky = gradient(w, h, skies[mood])
    img = Image.fromarray(sky.astype(np.uint8))

    # Sol o luna con halo.
    glow = Image.new("RGB", (w, h), (0, 0, 0))
    g = ImageDraw.Draw(glow)
    cx = int(w * rng.uniform(0.3, 0.7))
    cy = int(h * {"sunset": 0.5, "dusk": 0.56, "morning": 0.22, "noon": 0.14, "night": 0.2}[mood])
    r = int(min(w, h) * (0.05 if mood != "night" else 0.04))
    sun = {"sunset": (255, 224, 170), "dusk": (255, 200, 150), "morning": (255, 250, 230),
           "noon": (255, 255, 240), "night": (235, 235, 220)}[mood]
    g.ellipse((cx - r * 4, cy - r * 4, cx + r * 4, cy + r * 4), fill=tuple(int(c * 0.35) for c in sun))
    glow = glow.filter(ImageFilter.GaussianBlur(r * 2.2))
    img = Image.fromarray(np.clip(np.asarray(img, float) + np.asarray(glow, float), 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=sun)

    if mood == "night":
        for _ in range(260):
            x, y = rng.randrange(w), rng.randrange(int(h * 0.6))
            b = rng.randint(150, 255)
            s = rng.choice([1, 1, 1, 2])
            d.ellipse((x, y, x + s, y + s), fill=(b, b, b))

    # Capas de montes: las lejanas más claras (perspectiva aérea).
    far = {"sunset": (150, 92, 120), "dusk": (110, 70, 110), "morning": (120, 150, 180),
           "noon": (100, 140, 170), "night": (40, 52, 90)}[mood]
    near = {"sunset": (40, 30, 50), "dusk": (30, 24, 44), "morning": (50, 90, 60),
            "noon": (44, 96, 52), "night": (12, 16, 30)}[mood]
    layers = 5
    for i in range(layers):
        t = i / (layers - 1)
        col = tuple(int(far[c] + (near[c] - far[c]) * t) for c in range(3))
        base = h * (0.52 + 0.1 * i)
        prof = ridge(w, rng, 0, 0.55) * h * (0.09 - 0.012 * i) + base
        poly = [(0, h)] + [(x, float(prof[x])) for x in range(w)] + [(w, h)]
        d.polygon(poly, fill=col)
        if i < layers - 1:
            img = img.filter(ImageFilter.GaussianBlur(0.6))
            d = ImageDraw.Draw(img)

    # Grano y viñeta para que parezca una foto.
    arr = np.asarray(img, float)
    arr += np.random.default_rng(seed).normal(0, 5, arr.shape)
    yy, xx = np.mgrid[0:h, 0:w]
    v = 1 - 0.28 * (((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    arr *= np.clip(v, 0.6, 1)[:, :, None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def flower(seed: int, size: int = 640) -> Image.Image:
    """Flor sobre fondo verde desenfocado: la típica foto de perfil."""
    rng = random.Random(seed)
    bg = Image.fromarray(gradient(size, size, [(0, (90, 140, 70)), (1, (40, 80, 40))]).astype(np.uint8))
    d = ImageDraw.Draw(bg)
    for _ in range(40):
        x, y, r = rng.randrange(size), rng.randrange(size), rng.randint(20, 70)
        c = rng.choice([(150, 190, 100), (70, 120, 60), (200, 220, 150), (60, 100, 50)])
        d.ellipse((x - r, y - r, x + r, y + r), fill=c)
    bg = bg.filter(ImageFilter.GaussianBlur(28))

    petals = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    c = size / 2
    for layer, (n, length, width, col) in enumerate([(12, 0.36, 0.12, (214, 92, 140)), (10, 0.27, 0.10, (236, 130, 170))]):
        for k in range(n):
            a = 2 * math.pi * k / n + layer * 0.3
            petal = Image.new("RGBA", (size, size), (0, 0, 0, 0))
            pd = ImageDraw.Draw(petal)
            L, W = size * length, size * width
            pd.ellipse((c - W / 2, c - L, c + W / 2, c), fill=col + (255,))
            pd.line((c, c - L * 0.9, c, c - L * 0.2), fill=tuple(max(0, v - 40) for v in col) + (140,), width=2)
            petals.alpha_composite(petal.rotate(math.degrees(a), center=(c, c), resample=Image.BICUBIC))
    petals = petals.filter(ImageFilter.GaussianBlur(0.8))
    img = bg.convert("RGBA")
    img.alpha_composite(petals)
    d = ImageDraw.Draw(img)
    r = size * 0.075
    d.ellipse((c - r, c - r, c + r, c + r), fill=(240, 190, 60))
    for _ in range(90):
        a, rr = rng.uniform(0, 2 * math.pi), rng.uniform(0, r * 0.9)
        x, y = c + rr * math.cos(a), c + rr * math.sin(a)
        d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(190, 120, 30))
    return img.convert("RGB")


def heart_sticker(size: int = 512) -> Image.Image:
    """Corazón con borde blanco, como un sticker."""
    pts = []
    for i in range(400):
        t = 2 * math.pi * i / 400
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((size / 2 + x * size / 46, size / 2 - y * size / 46 - size * 0.02))
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).polygon([(x + 6, y + 10) for x, y in pts], fill=(0, 0, 0, 90))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(10)))
    border = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(border).polygon(pts, fill=(255, 255, 255, 255))
    border = border.filter(ImageFilter.MaxFilter(25))
    img.alpha_composite(border)
    d = ImageDraw.Draw(img)
    d.polygon(pts, fill=(226, 44, 74))
    d.ellipse((size * 0.3, size * 0.28, size * 0.4, size * 0.36), fill=(255, 140, 160))
    return img


def jpeg(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=82, optimize=True, progressive=True)
    return buf.getvalue()


def recipe_pdf(pages: list[list[str]]) -> bytes:
    """Receta escrita «a mano»: dos páginas A5 en PDF."""
    w, h = 1240, 1754
    hand = ImageFont.truetype(str(FONTS / "Bradley Hand Bold.ttf"), 46)
    head = ImageFont.truetype(str(FONTS / "Bradley Hand Bold.ttf"), 72)
    out = []
    for lines in pages:
        p = Image.new("RGB", (w, h), (252, 248, 236))
        d = ImageDraw.Draw(p)
        for y in range(260, h - 80, 64):
            d.line((90, y, w - 90, y), fill=(200, 214, 232), width=2)
        d.line((150, 0, 150, h), fill=(232, 170, 170), width=3)
        d.text((180, 120), lines[0], font=head, fill=(40, 52, 110))
        # Cada línea apoyada en su renglón.
        for i, line in enumerate(lines[2:]):
            d.text((180, 260 + 64 * i), line, font=hand, fill=(40, 52, 110), anchor="ls")
        out.append(p.resize((w * 6 // 10, h * 6 // 10), Image.LANCZOS))
    buf = io.BytesIO()
    out[0].save(buf, "PDF", save_all=True, append_images=out[1:], resolution=90)
    return buf.getvalue()


# ---------------------------------------------------------------- audio


def voice_note(text: str, voice: str, rate: int) -> bytes:
    """Nota de voz sintética en Ogg/Opus, como las de WhatsApp."""
    with tempfile.TemporaryDirectory() as tmp:
        aiff, opus = Path(tmp) / "v.aiff", Path(tmp) / "v.opus"
        subprocess.run(["say", "-v", voice, "-r", str(rate), "-o", str(aiff), text], check=True)
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", str(aiff), "-ac", "1", "-ar", "48000",
             "-c:a", "libopus", "-b:a", "24k", "-application", "voip", "-map_metadata", "-1",
             "-fflags", "+bitexact", "-flags:a", "+bitexact", str(opus)],
            check=True,
        )
        return opus.read_bytes()


# ---------------------------------------------------------------- textos

ES = {
    "txt": "Chat de WhatsApp con Abuela.txt",
    "me": "Lucía",
    "her": "Abuela",
    "date": lambda d, m, y, hh, mm: f"{d}/{m}/{y % 100}, {hh}:{mm:02d}",
    "attached": "(archivo adjunto)",
    "encryption": "Los mensajes y las llamadas están cifrados de extremo a extremo. Solo las personas en este chat pueden leerlos, escucharlos o compartirlos.",
    "deleted": "Eliminaste este mensaje.",
    "edited": "<Se editó este mensaje.>",
    "missed": "Llamada perdida",
    "location": "ubicación",
    "poll": ("ENCUESTA:", "OPCIÓN", "voto", "votos"),
    "recipe": "Receta de croquetas.pdf",
    "voices": ("Grandma (Español (España))", "Mónica"),
    "lines": {
        "hi": "Hola cariño 😘 ¿Vienes este finde al pueblo?",
        "yes": "¡Hola abuela! Sí, cojo el tren mañana por la tarde 🚆",
        "bring": "¿Necesitas que te lleve algo?",
        "jacket": "Nada, que aquí tengo de todo. Tráete una chaqueta, que por las noches refresca",
        "sunset": "Mira qué atardecer hay hoy",
        "wow": "¡Qué bonito! 😍",
        "pollIntro": "Te hago una encuesta, que estás muy _moderna_ 😂",
        "pollQ": "¿Qué hacemos de comer el domingo?",
        "pollO": [("Croquetas", 2), ("Cocido", 1), ("Paella", 0)],
        "croquetas": "Croquetas, que ya sé que te chiflan",
        "recipeIntro": "Te mando la receta, por si algún día te animas",
        "treasure": "Jajaja vale, la guardo como un tesoro 📖",
        "voice1": "Hola, cariño, soy la abuela. Que te he llamado y no me lo coges. "
                  "Que ya tengo las croquetas hechas, y te he guardado una fiambrera para que te la lleves. "
                  "Avísame cuando cojas el tren, ¿eh? Un besito.",
        "shower": "Perdona abuela, estaba en la ducha 🙈",
        "times": "Salgo a las 17:30 y llego a las 19:45",
        "oops": "Uy, eso era para otra persona 😅",
        "waiting": "Te espero aquí, en la puerta de la estación",
        "locName": "Estación de tren",
        "locAddr": "Plaza de la Estación, s/n",
        "proud": "Ya sé mandar la ubicación, ¿has visto? 😎",
        "level": "Pero bueno, ¡qué nivel! 👏👏",
        "voice2": "Abuela, ya estoy en el tren. Llego a las ocho menos cuarto. "
                  "¡Guárdame dos croquetas, que te conozco!",
        "walk": "Las fotos del paseo de esta mañana 🌄",
        "fridge": "Qué guapas. Esta me la imprimes y la pongo en la nevera",
        "home": "Ya he llegado a casa 🏠",
        "thanks": "Gracias por todo, abuela. Las croquetas estaban de *diez* ❤️",
        "always": "Gracias a ti por venir, mi vida. Aquí te esperamos siempre 💐",
    },
    "recipePages": [
        ["Croquetas de la abuela", "", "Ingredientes (para unas 40):", "- 1 litro de leche entera",
         "- 100 g de mantequilla", "- 100 g de harina", "- 150 g de jamón picado", "- 1 pechuga de pollo cocida",
         "- Nuez moscada y sal", "- 2 huevos y pan rallado", "", "Truco: la leche, templada.",
         "Y paciencia, que la bechamel", "no se hace con prisas."],
        ["Paso a paso", "", "1. Derrite la mantequilla y", "   sofríe el jamón y el pollo.",
         "2. Añade la harina y remueve", "   dos minutos, sin que se queme.", "3. Echa la leche poco a poco",
         "   sin dejar de remover.", "4. Cuando se despegue de la sartén,", "   a una fuente y a la nevera.",
         "5. Al día siguiente: formar,", "   huevo, pan rallado y a freír.", "", "¡Y me guardas una!"],
    ],
}

EN = {
    "txt": "WhatsApp Chat with Grandma.txt",
    "me": "Lucy",
    "her": "Grandma",
    "date": lambda d, m, y, hh, mm: f"{m}/{d}/{y % 100}, {(hh - 1) % 12 + 1}:{mm:02d} {'AM' if hh < 12 else 'PM'}",
    "attached": "(file attached)",
    "encryption": "Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.",
    "deleted": "You deleted this message",
    "edited": "<This message was edited>",
    "missed": "Missed voice call",
    "location": "location",
    "poll": ("POLL:", "OPTION", "vote", "votes"),
    "recipe": "Croquettes recipe.pdf",
    "voices": ("Grandma (Inglés (EE. UU.))", "Samantha"),
    "lines": {
        "hi": "Hi sweetie 😘 Are you coming to the village this weekend?",
        "yes": "Hi Grandma! Yes, I'm taking the train tomorrow afternoon 🚆",
        "bring": "Do you need me to bring anything?",
        "jacket": "Nothing, I've got everything here. Bring a jacket, it gets chilly at night",
        "sunset": "Look at today's sunset",
        "wow": "So pretty! 😍",
        "pollIntro": "Here's a poll, since you're so _modern_ now 😂",
        "pollQ": "What shall we have for Sunday lunch?",
        "pollO": [("Croquettes", 2), ("Stew", 1), ("Paella", 0)],
        "croquetas": "Croquettes, I know you love them",
        "recipeIntro": "Here's the recipe, in case you ever feel brave",
        "treasure": "Haha ok, I'll keep it like a treasure 📖",
        "voice1": "Hi sweetheart, it's Grandma. I called you and you didn't pick up. "
                  "The croquettes are ready, and I've saved you a box to take home. "
                  "Let me know when you get on the train, OK? Big kiss.",
        "shower": "Sorry Grandma, I was in the shower 🙈",
        "times": "I leave at 5:30 and get in at 7:45",
        "oops": "Oops, that was meant for someone else 😅",
        "waiting": "I'll wait for you here, at the station entrance",
        "locName": "Train station",
        "locAddr": "Station Square",
        "proud": "I can send my location now, did you see? 😎",
        "level": "Look at you! 👏👏",
        "voice2": "Grandma, I'm on the train now. I'll be there at a quarter to eight. "
                  "Save me two croquettes, I know you!",
        "walk": "Photos from this morning's walk 🌄",
        "fridge": "Lovely. Print this one for me and I'll put it on the fridge",
        "home": "Just got home 🏠",
        "thanks": "Thanks for everything, Grandma. The croquettes were a *ten* ❤️",
        "always": "Thank you for coming, my love. We'll always be waiting for you here 💐",
    },
    "recipePages": [
        ["Grandma's croquettes", "", "Ingredients (about 40):", "- 1 litre of whole milk", "- 100 g butter",
         "- 100 g flour", "- 150 g chopped ham", "- 1 cooked chicken breast", "- Nutmeg and salt",
         "- 2 eggs and breadcrumbs", "", "Tip: warm the milk first.", "And be patient, a good bechamel",
         "can't be rushed."],
        ["Step by step", "", "1. Melt the butter and fry", "   the ham and chicken.", "2. Add the flour and stir",
         "   for two minutes, don't burn it.", "3. Pour in the milk little by", "   little, stirring all the time.",
         "4. When it comes away from the pan,", "   into a dish and into the fridge.", "5. Next day: shape them,",
         "   egg, breadcrumbs and fry.", "", "And save one for me!"],
    ],
}

# Ubicación de ejemplo: una estación de tren (lugar público).
LOC = "https://maps.google.com/?q=41.0682,-2.6431"


def build(lang: dict, media: dict[str, bytes], voices: dict[str, bytes]) -> bytes:
    L = lang["lines"]
    me, her = lang["me"], lang["her"]
    out: list[str] = []

    def at(d: int, hh: int, mm: int) -> str:
        return lang["date"](d, 11, 2025, hh, mm)

    def msg(d: int, hh: int, mm: int, who: str | None, body: str) -> None:
        out.append(f"{at(d, hh, mm)} - {f'{who}: ' if who else ''}{body}")

    def attach(d: int, hh: int, mm: int, who: str, name: str, caption: str | None = None) -> None:
        msg(d, hh, mm, who, f"‎{name} {lang['attached']}")
        if caption:
            out.append(caption)

    head, opt, one, many = lang["poll"]
    poll = "\n".join([head, L["pollQ"]] + [f"{opt}: {t} ({n} {one if n == 1 else many})" for t, n in L["pollO"]])

    msg(14, 18, 2, None, lang["encryption"])
    msg(14, 18, 2, her, L["hi"])
    msg(14, 18, 5, me, L["yes"])
    msg(14, 18, 5, me, L["bring"])
    msg(14, 18, 9, her, L["jacket"])
    attach(14, 18, 10, her, "IMG-20251114-WA0003.jpg", L["sunset"])
    msg(14, 18, 12, me, L["wow"])
    msg(14, 18, 13, me, L["pollIntro"])
    msg(14, 18, 13, me, poll)
    msg(14, 18, 20, her, L["croquetas"])
    attach(14, 18, 21, her, lang["recipe"], lang["recipe"].removesuffix(".pdf"))
    msg(14, 18, 22, me, L["treasure"])

    msg(15, 9, 41, her, lang["missed"])
    attach(15, 9, 45, her, "PTT-20251115-WA0007.opus")
    msg(15, 10, 2, me, L["shower"])
    msg(15, 10, 2, me, L["times"])
    msg(15, 10, 3, me, lang["deleted"])
    msg(15, 10, 3, me, L["oops"])
    # Ubicación con nombre: nombre, dirección y el enlace en la última línea.
    msg(15, 17, 20, her, L["locName"])
    out.append(L["locAddr"])
    out.append(f"{lang['location']}: {LOC}")
    msg(15, 17, 20, her, L["waiting"])
    msg(15, 17, 21, her, L["proud"])
    msg(15, 17, 25, me, L["level"])
    attach(15, 17, 26, me, "PTT-20251115-WA0011.opus")
    attach(15, 17, 40, her, "STK-20251115-WA0012.webp")

    for i in range(4):
        attach(16, 12, 30, me, f"IMG-20251116-WA00{15 + i}.jpg")
    msg(16, 12, 31, me, L["walk"])
    msg(16, 12, 40, her, f"{L['fridge']} {lang['edited']}")
    msg(16, 21, 15, me, L["home"])
    msg(16, 21, 15, me, L["thanks"])
    msg(16, 21, 18, her, L["always"])

    text = "\n".join(out) + "\n"
    files = {**media, **voices, lang["recipe"]: recipe_pdf(lang["recipePages"])}
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(zipfile.ZipInfo(lang["txt"], ZIP_DATE), text.encode("utf-8"), zipfile.ZIP_DEFLATED)
        for name, data in files.items():
            # Lo ya comprimido (jpg, opus, webp) va tal cual.
            how = zipfile.ZIP_DEFLATED if name.endswith(".pdf") else zipfile.ZIP_STORED
            z.writestr(zipfile.ZipInfo(name, ZIP_DATE), data, how)
    return buf.getvalue()


def main() -> None:
    if not shutil.which("ffmpeg") or not shutil.which("say"):
        raise SystemExit("Hacen falta ffmpeg y say (macOS).")
    OUT.mkdir(parents=True, exist_ok=True)

    media = {
        "IMG-20251114-WA0003.jpg": jpeg(landscape(3, 960, 1280, "sunset")),
        "IMG-20251116-WA0015.jpg": jpeg(landscape(15, 1280, 960, "morning")),
        "IMG-20251116-WA0016.jpg": jpeg(landscape(16, 1280, 960, "noon")),
        "IMG-20251116-WA0017.jpg": jpeg(landscape(17, 1280, 960, "dusk")),
        "IMG-20251116-WA0018.jpg": jpeg(landscape(18, 1280, 960, "night")),
    }
    buf = io.BytesIO()
    heart_sticker().save(buf, "WEBP", quality=85)
    media["STK-20251115-WA0012.webp"] = buf.getvalue()

    (OUT / "avatar.jpg").write_bytes(jpeg(flower(7)))
    (OUT / "me.jpg").write_bytes(jpeg(landscape(21, 640, 640, "morning")))

    for code, lang in (("es", ES), ("en", EN)):
        grandma, girl = lang["voices"]
        voices = {
            "PTT-20251115-WA0007.opus": voice_note(lang["lines"]["voice1"], grandma, 150),
            "PTT-20251115-WA0011.opus": voice_note(lang["lines"]["voice2"], girl, 185),
        }
        data = build(lang, media, voices)
        (OUT / f"{code}.zip").write_bytes(data)
        print(f"{code}.zip  {len(data) // 1024} kB")


if __name__ == "__main__":
    main()
