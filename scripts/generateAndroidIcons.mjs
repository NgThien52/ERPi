import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const sourceLogo = existsSync(path.join(root, 'public', 'logo.png'))
  ? path.join(root, 'public', 'logo.png')
  : path.join(root, 'logo.png');

if (!existsSync(sourceLogo)) {
  console.error('Missing logo.png at public/logo.png or root');
  process.exit(1);
}

const pyScript = `
import os
from PIL import Image, ImageDraw

src_path = r"${sourceLogo.replace(/\\/g, '\\\\')}"
res_dir = r"${path.join(root, 'android', 'app', 'src', 'main', 'res').replace(/\\/g, '\\\\')}"

img = Image.open(src_path).convert("RGBA")
# Trim outer uniform margin if any, keeping aspect ratio
bg_color = (237, 241, 246, 255) # #EDF1F6

fg_sizes = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}

legacy_sizes = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

def fit_center(base_img, target_px, inner_ratio, bg=None):
    canvas = Image.new("RGBA", (target_px, target_px), bg if bg else (0, 0, 0, 0))
    inner = int(round(target_px * inner_ratio))
    resized = base_img.copy()
    resized.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    x = (target_px - resized.width) // 2
    y = (target_px - resized.height) // 2
    canvas.paste(resized, (x, y), resized)
    return canvas

for folder, size in fg_sizes.items():
    out_dir = os.path.join(res_dir, folder)
    os.makedirs(out_dir, exist_ok=True)
    fg = fit_center(img, size, 0.62, None)
    fg.save(os.path.join(out_dir, "ic_launcher_foreground.png"), "PNG")

for folder, size in legacy_sizes.items():
    out_dir = os.path.join(res_dir, folder)
    os.makedirs(out_dir, exist_ok=True)
    sq = fit_center(img, size, 0.82, bg_color)
    sq.save(os.path.join(out_dir, "ic_launcher.png"), "PNG")

    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    rnd = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rnd.paste(sq, (0, 0), mask)
    rnd.save(os.path.join(out_dir, "ic_launcher_round.png"), "PNG")

print("Generated high-DPI Android icons (up to 432x432px) successfully.")
`;

execFileSync('python', ['-c', pyScript], { stdio: 'inherit' });
