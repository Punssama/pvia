import {useEffect, useRef, type ReactNode} from 'react';
import {Hop} from '../lib/hop';
import {LogoShape} from './Logo';

const SPOTS = [75, 200, 325];
const FLOOR = 196;
const KEY = {w: 96, h: 40};
const SIZE = 1.7;

/** Chữ P của logo nhảy qua lại trên ba phím. */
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
        `translate(${hop.x} ${FLOOR - hop.y}) rotate(${hop.tilt}) scale(${SIZE * hop.scaleX} ${SIZE * hop.scaleY}) translate(-34 -59)`,
      );
      hop.keys.forEach((k, i) => {
        keys[i].setAttribute('transform', `translate(0 ${k.x})`);
        lights[i].style.opacity = String(hop.glow[i]);
      });
      // Bóng chỉ rơi trên mặt phím, nhạt và nhỏ dần khi P bay cao
      const gap = Math.min(...SPOTS.map((s) => Math.abs(s - hop.x)));
      const near = Math.max(0, 1 - gap / 34) * Math.max(0.25, 1 - Math.max(0, hop.y) / 110);
      shadow.setAttribute('cx', String(hop.x));
      shadow.setAttribute('rx', String(12 + 18 * near));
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
    <svg ref={svg} className="hop" viewBox="0 0 400 250" aria-hidden="true">
      {SPOTS.map((x) => (
        <g key={x} className="hop-key">
          <rect className="hop-side" x={x - KEY.w / 2} y={FLOOR - 6} width={KEY.w} height={KEY.h} rx={14} />
          <rect className="hop-top" x={x - KEY.w / 2} y={FLOOR - 6} width={KEY.w} height={KEY.h - 10} rx={14} />
          <rect className="hop-light" x={x - KEY.w / 2} y={FLOOR - 6} width={KEY.w} height={KEY.h - 10} rx={14} />
        </g>
      ))}
      <ellipse className="hop-shadow" cy={FLOOR + 1} ry={4} />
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
