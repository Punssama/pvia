import type {VIAKey} from '@the-via/reader';
import {RotateCcw} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import type {BoardScene, KeyLook, LayerWave} from '../lib/board3d';
import {visibleKeys, type Definition} from '../lib/definitions';
import {t} from '../lib/i18n';
import type {Light} from '../lib/light';
import {useColors} from '../lib/theme';

export const keyId = (k: VIAKey) => (k.row >= 0 ? `${k.row},${k.col}` : `e${k.ei}`);

type Props = {
  definition: Definition;
  choices: number[];
  label: (key: VIAKey) => string;
  title?: (key: VIAKey) => string;
  tone?: (key: VIAKey) => KeyLook['tone'];
  onSelect?: (key: VIAKey) => void;
  light?: Light;
  /** Đèn sáng hết cỡ, dùng ở mục Đèn */
  showcase?: boolean;
  /** Lần đổi layer gần nhất; `id` mới thì các phím lật sang chữ mới theo sóng */
  wave?: LayerWave;
  /** Báo mỗi khi có phím vật lý được nhấn. Trả về hàm huỷ đăng ký. */
  onPress?: (listener: (id: string) => void) => () => void;
};

export function Board(props: Props) {
  const {definition, choices, label, title, tone, onSelect, light, showcase, wave, onPress} = props;
  const colors = useColors();
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [scene, setScene] = useState<BoardScene>();
  const [failed, setFailed] = useState(false);
  const layout = choices.join();
  const keys = visibleKeys(definition, choices).filter((k) => !k.d);

  useEffect(() => {
    let made: BoardScene | undefined;
    let alive = true;
    // three.js nặng nên chỉ tải khi cần
    import('../lib/board3d')
      .then(async ({BoardScene}) => {
        await document.fonts.load("700 40px 'Nunito Variable'", 'aĐạ').catch(() => {});
        if (!alive) return;
        made = new BoardScene(
          host.current!,
          visibleKeys(definition, choices).filter((k) => !k.d).map((key) => ({id: keyId(key), key})),
          definition.layouts.width,
          definition.layouts.height,
        );
        made.onHover = (k) => {
          if (host.current) host.current.title = (k && latest.current.title?.(k)) ?? '';
        };
        setScene(made);
      })
      .catch((e) => {
        console.warn('3D:', e);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      setScene(undefined);
      made?.dispose();
    };
  }, [definition, layout]);

  const interactive = !!onSelect;
  useEffect(() => {
    if (scene) scene.onPick = interactive ? (k) => latest.current.onSelect?.(k) : undefined;
  }, [scene, interactive]);
  useEffect(() => scene?.setPalette(colors), [scene, colors]);
  const lastWave = useRef(wave?.id);
  useEffect(() => {
    if (!scene) return;
    scene.setKeys(
      keys.map((k) => ({id: keyId(k), text: label(k), tone: tone?.(k) ?? ''})),
      wave?.id !== lastWave.current ? wave : undefined,
    );
    lastWave.current = wave?.id;
  });
  const lightKey = JSON.stringify(light);
  useEffect(() => scene?.setLight(light, !!showcase), [scene, lightKey, showcase]);
  useEffect(() => (scene && onPress ? onPress((id) => scene.hit(id)) : undefined), [scene, onPress]);

  return (
    <div className="stage">
      {!failed && (
        <>
          <div
            ref={host}
            className={`board3d ${scene ? 'ready' : ''}`}
            role="img"
            aria-label={t('Bàn phím 3D', '3D keyboard')}
            style={{aspectRatio: `${definition.layouts.width + 1.5} / ${definition.layouts.height + 0.9}`}}
          />
          <button
            type="button" className="reset-view quiet" onClick={() => scene?.resetView()}
            aria-label={t('Đặt lại góc nhìn', 'Reset view')}
            title={t('Đặt lại góc nhìn. Kéo chuột trên bàn phím để xoay.', 'Reset view. Drag the keyboard to rotate it.')}
          >
            <RotateCcw size={18} />
          </button>
        </>
      )}
      {failed && (
        <p className="notice warn">
          {t(
            'Trình duyệt không mở được WebGL nên không vẽ được bàn phím 3D. Bạn vẫn chọn phím được ở danh sách dưới.',
            'This browser could not start WebGL, so the 3D keyboard is unavailable. You can still pick keys from the list below.',
          )}
        </p>
      )}
      {/* Cho người dùng phím Tab hoặc trình đọc màn hình; hiện hẳn ra khi không có WebGL */}
      {onSelect && (
        <div className={failed ? 'key-list' : 'sr-only'}>
          {keys.map((k) => (
            <button
              key={keyId(k)} type="button" title={title?.(k)} aria-pressed={tone?.(k) === 'selected'}
              onClick={() => onSelect(k)} onFocus={() => scene?.focus(keyId(k))} onBlur={() => scene?.focus()}
            >
              {label(k).replace('\n', ' ') || t('Trống', 'None')}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
