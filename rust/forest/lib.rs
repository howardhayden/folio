//! A single module owns one scene. All buffers are allocated here. The JS
//! adapter writes through a fresh view after each possibly allocating call.
//! No pointers supplied by JS are dereferenced and no browser calls are made.
use std::cell::RefCell;

const INK: &[u8; 17] = b" .,:;clodxkO0KXNM";
const TABLE: usize = 256 * 4 * 256;
type Pose = [f64; 6]; // stamp, left, top, shear, opacity, glint

struct Row {
    dots_end: usize,
    highlights_end: usize,
}
struct Stamp {
    width: usize,
    rows: Vec<Row>,
    // High byte is the palette offset, low byte the local x coordinate.
    dots: Vec<u16>,
    highlights: Vec<u8>,
}
impl Stamp {
    fn new(width: usize, data: &[u8]) -> Self {
        assert!((1..=256).contains(&width));
        // Store all rows of a stamp contiguously. This removes thousands
        // of small allocations and keeps neighbouring needles together.
        let mut dots = Vec::with_capacity(data.len() / 4);
        let mut highlights = Vec::new();
        let rows = data
            .chunks_exact(width)
            .map(|bytes| {
                for (x, &color) in bytes.iter().enumerate() {
                    let base = color & 7;
                    if base != 0 {
                        assert!(base <= 4);
                        dots.push(((base as u16 - 1) << 8) | x as u16);
                    }
                    if color & 8 != 0 {
                        highlights.push(x as u8);
                    }
                }
                Row {
                    dots_end: dots.len(),
                    highlights_end: highlights.len(),
                }
            })
            .collect();
        Self {
            width,
            rows,
            dots,
            highlights,
        }
    }

    fn paint(&self, pixels: &mut [u8], width: usize, height: usize, blend: &[u8], pose: Pose) {
        let [_, left, top, shear, alpha, glint] = pose;
        let h = self.rows.len();
        let small = blend.len() == 3 * TABLE;
        let span = self.width + (shear.abs() * h as f64) as usize;
        let table = if shear == 0. {
            &blend[..TABLE]
        } else if small && span < 32 && h * (span / 4 + 1) <= 256 {
            &blend[TABLE * 2..]
        } else {
            &blend[TABLE..TABLE * 2]
        };
        let origin = ((left + shear * h as f64) as f32 as f64 + top * shear as f32 as f64) as f32;
        let base = &table[alpha as usize * 1024..][..1024];
        let light = &table[glint as usize * 1024 + 256..][..256];
        let top = top as i32;
        let left = left as i32;
        let mut first = 0;
        let mut lit = 0;
        for (y, row) in self.rows.iter().enumerate() {
            let dots = &self.dots[first..row.dots_end];
            let highlights = &self.highlights[lit..row.highlights_end];
            first = row.dots_end;
            lit = row.highlights_end;
            let target = top + y as i32;
            if target as usize >= height {
                continue;
            }
            // Canvas nearest sampling at pixel centres. Anchor at the roots.
            let x = if small {
                (origin - (target as f32 + 0.5) * shear as f32 + 0.5).floor() as i32
            } else {
                left + (shear * (h as f64 - y as f64 - 0.5) + 0.5).floor() as i32
            };
            let start = target as usize * width;
            // Every stored column is a u8 inside the original stamp. A
            // full 256-byte window lets the compiler prove the inner
            // accesses in bounds once, even for narrow trees.
            if x >= 0
                && x as usize + self.width <= width
                && start + x as usize + 256 <= pixels.len()
            {
                let at = start + x as usize;
                let span = &mut pixels[at..at + 256];
                for &dot in dots {
                    let dst = &mut span[dot as u8 as usize];
                    *dst = base[(dot as usize & 768) + *dst as usize];
                }
                for &col in highlights {
                    let dst = &mut span[col as usize];
                    *dst = light[*dst as usize];
                }
            } else {
                // Crowns can cross the map boundary during a trail change.
                let line = &mut pixels[start..start + width];
                for &dot in dots {
                    if let Some(dst) = line.get_mut((x + dot as u8 as i32) as usize) {
                        *dst = base[(dot as usize & 768) + *dst as usize];
                    }
                }
                for &col in highlights {
                    if let Some(dst) = line.get_mut((x + col as i32) as usize) {
                        *dst = light[*dst as usize];
                    }
                }
            }
        }
    }
}

#[derive(Default)]
struct Scene {
    width: usize,
    height: usize,
    cols: usize,
    rows: usize,
    floor: Vec<u8>,
    pixels: Vec<u8>,
    blend: Vec<u8>,
    scratch: Vec<u8>,
    stamps: Vec<Stamp>,
    poses: Vec<Pose>,
    x: Vec<usize>,
    y: Vec<usize>,
    grain: Vec<f32>,
    tone: Vec<f32>,
    last: Vec<f32>,
    output: Vec<u8>,
}
fn edges(length: usize, count: usize) -> Vec<usize> {
    (0..=count)
        .map(|i| (i * length + count / 2) / count)
        .collect()
}
impl Scene {
    fn new(width: usize, height: usize, cols: usize, rows: usize, count: usize) -> Self {
        assert!(width <= 4096 && height <= 4096 && count <= 100_000);
        assert!((1..=width).contains(&cols) && (1..=height).contains(&rows));
        let n = cols * rows;
        Self {
            width,
            height,
            cols,
            rows,
            floor: vec![255; width * height],
            pixels: vec![255; width * height],
            blend: vec![0; TABLE * 2],
            scratch: vec![0; 256 * 256],
            stamps: Vec::new(),
            poses: vec![[0.; 6]; count],
            x: edges(width, cols),
            y: edges(height, rows),
            grain: vec![0.; n],
            tone: vec![0.; n],
            last: vec![0.; n],
            output: vec![32; n * 2],
        }
    }
    fn render(&mut self) {
        self.pixels.copy_from_slice(&self.floor);
        for pose in &self.poses {
            self.stamps[pose[0] as usize].paint(
                &mut self.pixels,
                self.width,
                self.height,
                &self.blend,
                *pose,
            );
        }
        self.typeset(0, self.rows);
    }

    fn typeset(&mut self, first: usize, end: usize) {
        // The original halftone uses red only. Keep the exact number of
        // source samples per cell, including the fractional far edge.
        let w = self.width;
        let cols = self.cols;
        let fine = w <= cols * 2 && self.height <= self.rows * 2;
        // Local contrast needs one neighboring row on each side. Include
        // these samples even if a new opening is split across callbacks.
        let above = first.saturating_sub(1);
        let below = (end + 1).min(self.rows);
        for (i, ys) in self.y[above..=below].windows(2).enumerate() {
            let r = above + i;
            let dst = &mut self.tone[r * cols..][..cols];
            if fine {
                // High detail cells are either one or two pixels on each
                // axis. Repeat a one-pixel axis, preserving mean and peak.
                let a = &self.pixels[ys[0] * w..][..w];
                let b = &self.pixels[(ys[1] - 1) * w..][..w];
                for (tone, xs) in dst.iter_mut().zip(self.x.windows(2)) {
                    let l = xs[0];
                    let r = xs[1] - 1;
                    let (p, q, u, v) = (a[l], a[r], b[l], b[r]);
                    let sum = 1020 - (p as u32 + q as u32 + u as u32 + v as u32);
                    let peak = 255 - p.min(q).min(u.min(v));
                    *tone = ((sum as f64 * (0.25 * 0.977) + peak as f64 * 0.023) / 222.) as f32;
                }
                continue;
            }
            for (tone, xs) in dst.iter_mut().zip(self.x.windows(2)) {
                let mut sum = 0u32;
                let mut peak = 0u8;
                for y in ys[0]..ys[1] {
                    let start = y * w;
                    for &red in &self.pixels[start + xs[0]..start + xs[1]] {
                        let v = 255 - red;
                        peak = peak.max(v);
                        sum += v as u32;
                    }
                }
                let area = (xs[1] - xs[0]) * (ys[1] - ys[0]);
                *tone = ((sum as f64 / area as f64 * 0.977 + peak as f64 * 0.023) / 222.) as f32;
            }
        }
        let (body, shadow) = self.output.split_at_mut(self.rows * cols);
        for r in first..end {
            let start = r * cols;
            let up = r.saturating_sub(1) * cols;
            let down = (r + 1).min(self.rows - 1) * cols;
            let center = &self.tone[start..][..cols];
            let above = &self.tone[up..][..cols];
            let below = &self.tone[down..][..cols];
            let history = &mut self.last[start..][..cols];
            let grain = &self.grain[start..][..cols];
            let ink = &mut body[start..][..cols];
            let dark = &mut shadow[start..][..cols];
            for c in 0..cols {
                let p = center[c] as f64;
                let l = center[c.saturating_sub(1)] as f64;
                let right = center[(c + 1).min(cols - 1)] as f64;
                let field = (l + right + above[c] as f64 + below[c] as f64) * 0.25;
                let value = p * 1.18 - 0.068 + 0.58 * (p - field);
                if (value - history[c] as f64).abs() > 0.022 {
                    history[c] = value as f32;
                }
                let grain = grain[c] as f64;
                let level = history[c] as f64 + grain * 0.226;
                let k = if p > 0. {
                    // Clamp while signed. Some ahead-of-time JS translators
                    // wrap negative values on a direct unsigned conversion.
                    ((level * 17. + 0.5) as i32).clamp(0, INK.len() as i32 - 1) as usize
                } else {
                    0
                };
                ink[c] = INK[k];
                dark[c] = if level > 0.61 - grain * 0.22 {
                    INK[k]
                } else {
                    b' '
                };
            }
        }
    }
}

thread_local! {static SCENE:RefCell<Scene>=RefCell::new(Scene::default());}
#[no_mangle]
pub extern "C" fn init(w: usize, h: usize, cols: usize, rows: usize, count: usize) {
    SCENE.with_borrow_mut(|s| *s = Scene::new(w, h, cols, rows, count));
}
// Some canvas engines use a fixed-point compositor for small projected
// bounds. Build its four transfer curves only when the probe detects it.
#[no_mangle]
pub extern "C" fn small_blends() {
    SCENE.with_borrow_mut(|s| {
        s.blend.resize(3 * TABLE, 0);
        for (index, v) in s.blend[2 * TABLE..].iter_mut().enumerate() {
            let opacity = (index >> 10) + 1;
            let dst = index & 255;
            let (color, alpha) = [(33, 255), (255, 255), (219, 219), (166, 166)][(index >> 8) & 3];
            *v = ((color * opacity >> 8) + (dst * (256 - (alpha * opacity >> 8)) >> 8)) as u8;
        }
    });
}
#[no_mangle]
pub extern "C" fn replant(count: usize) {
    assert!(count <= 100_000);
    SCENE.with_borrow_mut(|s| s.poses.resize(count, [0.; 6]));
}
macro_rules! buffer {
    ($name:ident) => {
        #[no_mangle]
        pub extern "C" fn $name() -> usize {
            SCENE.with_borrow_mut(|s| s.$name.as_mut_ptr() as usize)
        }
    };
}
buffer!(blend);
buffer!(floor);
buffer!(scratch);
buffer!(poses);
buffer!(grain);
buffer!(last);
buffer!(pixels);

// The opening comes from Canvas, including its original shear rounding.
// Only the idle scene is borrowed. Start with fresh hysteresis on each
// strip so interrupted proofs and the prior trail cannot affect a visit.
#[no_mangle]
pub extern "C" fn proof(first: usize, end: usize) -> usize {
    SCENE.with_borrow_mut(|s| {
        assert!(first < end && end <= s.rows);
        s.last[first * s.cols..end * s.cols].fill(0.);
        s.typeset(first, end);
        s.output.as_ptr() as usize
    })
}

#[no_mangle]
pub extern "C" fn stamp(w: usize, h: usize) {
    SCENE.with_borrow_mut(|s| s.stamps.push(Stamp::new(w, &s.scratch[..w * h])));
}
#[no_mangle]
pub extern "C" fn render() -> usize {
    SCENE.with_borrow_mut(|s| {
        s.render();
        s.output.as_ptr() as usize
    })
}
