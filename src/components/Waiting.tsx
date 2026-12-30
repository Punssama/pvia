import {useEffect, useRef, type ReactNode} from 'react';
import {Hop} from '../lib/hop';
import {LogoShape} from './Logo';

const LETTERS = ['P', 'V', 'I', 'A'];
const SPOTS = [62, 170, 278, 386];
/** Giữa mặt trên của phím, nơi chân chữ P chạm xuống */
const FLOOR = 172;
const KEY = {w: 94, top: 40, front: 44};
const SIZE = 1.3;
/** Giữa chân chữ P trong khung vẽ của logo */
const FOOT = '-21.5 -57';

/** Chữ P của logo nhảy qua lại trên bốn phím P, V, I, A. */
function HoppingLogo() {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const pick = (name: string) => [...svg.current!.querySelectorAll<SVGElement>(name)];
    const [body] = pick('.hop-body');
    const [shadow] = pick('.hop-shadow');
    const keys = pick('.hop-key');
    const lights = pick('.hop-light');
    const hop = new Hop(SPOTS);

    const draw = () => {
      body.setAttribute(
        'transform',
        `translate(${hop.x} ${FLOOR - hop.y}) rotate(${hop.tilt}) scale(${SIZE * hop.scaleX} ${SIZE * hop.scaleY}) translate(${FOOT})`,
      );
      hop.keys.forEach((k, i) => {
        keys[i].setAttribute('transform', `translate(0 ${k.x})`);
        lights[i].style.opacity = String(hop.glow[i]);
      });
      // Bóng chỉ rơi trên mặt phím, nhạt và nhỏ dần khi P bay cao
      const gap = Math.min(...SPOTS.map((s) => Math.abs(s - hop.x)));
      const near = Math.max(0, 1 - gap / 34) * Math.max(0.25, 1 - Math.max(0, hop.y) / 110);
      shadow.setAttribute('cx', String(hop.x + 8));
      shadow.setAttribute('rx', String(10 + 16 * near));
      shadow.style.opacity = String(near * 0.3);
    };
    draw();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      hop.advance(Math.max(0, now - last) / 1000);
      last = now;
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <svg ref={svg} className="hop" viewBox="0 0 448 248" aria-hidden="true">
      {SPOTS.map((x, i) => {
        const face = {x: x - KEY.w / 2, y: FLOOR - KEY.top / 2, width: KEY.w, rx: 15};
        const legend = {x, y: FLOOR + KEY.top / 2 + KEY.front / 2 + 1};
        return (
          <g key={x} className="hop-key">
            <rect className="hop-side" {...face} height={KEY.top + KEY.front} />
            <rect className="hop-top" {...face} height={KEY.top} />
            <text className="hop-letter" {...legend}>{LETTERS[i]}</text>
            <g className="hop-light">
              <rect {...face} height={KEY.top} />
              <text className="hop-letter" {...legend}>{LETTERS[i]}</text>
            </g>
          </g>
        );
      })}
      <ellipse className="hop-shadow" cy={FLOOR + 1} ry={5} />
      <g className="hop-body">
        <LogoShape />
      </g>
    </svg>
  );
}

/** Màn hình chờ: chưa kết nối, đang đọc cấu hình, hoặc kết nối hỏng. */
export const Waiting = ({title, text, children}: {title: string; text: string; children?: ReactNode}) => (
  <section className="waiting">
    <HoppingLogo />
    <div role="status">
      <h2>{title}</h2>
      <p className="muted">{text}</p>
    </div>
    {children}
  </section>
);
