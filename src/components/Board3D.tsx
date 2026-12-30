import {useEffect, useRef} from 'react';
import {visibleKeys} from '../lib/definitions';
import {BoardScene, type KeyLook, type Palette} from '../lib/board3d';
import type {BoardProps} from './Board';
import {keyId} from './KeyboardView';

const TONES = ['selected', 'pressed', 'seen', 'faded'] as const;

/** Lấy màu thật từ CSS để 2D và 3D luôn cùng bảng màu. */
const readPalette = (host: HTMLElement): Palette => {
  const probe = document.createElement('i');
  host.append(probe);
  const get = (name: string) => {
    probe.style.color = `var(--${name})`;
    return getComputedStyle(probe).color;
  };
  const palette: Palette = {
    case: get('case'), alpha: get('alpha'), mod: get('mod'), accent: get('accent'),
    hot: get('hot'), ink: get('ink'), onAccent: get('on-accent'), onHot: get('on-hot'),
  };
  probe.remove();
  return palette;
};

export default function Board3D(props: BoardProps & {theme: string; view: number; onFail: () => void}) {
  const {definition, choices, label, title, className, onSelect, light, animateLight, wave, theme, view, onFail} = props;
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<BoardScene>(null);
  const latest = useRef({onSelect, title});
  latest.current = {onSelect, title};
  const interactive = !!onSelect;
  const layout = choices.join();

  useEffect(() => {
    const el = host.current!;
    const {width, height} = definition.layouts;
    let s: BoardScene;
    try {
      s = new BoardScene(
        el,
        visibleKeys(definition, choices).filter((k) => !k.d).map((key) => ({id: keyId(key), key})),
        width,
        height,
      );
    } catch (e) {
      console.warn('Không dựng được cảnh 3D', e);
      onFail();
      return;
    }
    s.onHover = (k) => (el.title = (k && latest.current.title?.(k)) ?? '');
    scene.current = s;
    void document.fonts.load("500 40px 'Be Vietnam Pro'", 'aĐạ').then(() => scene.current === s && s.redraw());
    return () => {
      scene.current = null;
      s.dispose();
    };
    // eslint-disable-next-line
  }, [definition, layout]);

  useEffect(() => {
    if (scene.current)
      scene.current.onPick = interactive ? (k) => latest.current.onSelect?.(k) : undefined;
  }, [interactive, definition, layout]);
  useEffect(() => scene.current?.setPalette(readPalette(host.current!)), [theme, definition, layout]);
  useEffect(() => {
    const looks = visibleKeys(definition, choices).map((k): KeyLook => {
      const classes = className?.(k) ?? '';
      return {id: keyId(k), text: label(k), tone: TONES.find((t) => classes.includes(t)) ?? ''};
    });
    scene.current?.setKeys(looks);
  });
  const lightKey = JSON.stringify(light);
  useEffect(() => scene.current?.setLight(light, !!animateLight), [lightKey, animateLight, definition, layout]);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) scene.current?.wave();
    first.current = false;
  }, [wave]);
  useEffect(() => scene.current?.resetView(), [view]);

  return (
    <div
      ref={host}
      className="board3d"
      role="img"
      aria-label="Bàn phím 3D. Chuyển sang 2D để chọn phím bằng bàn phím."
      style={{aspectRatio: `${definition.layouts.width + 1.5} / ${definition.layouts.height + 0.9}`}}
    />
  );
}
