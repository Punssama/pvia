import {Box, RotateCcw, Square} from 'lucide-react';
import {lazy, Suspense, useState, type ReactNode} from 'react';
import type {Light} from '../lib/light';
import {useTheme} from '../lib/theme';
import {KeyboardView, type KeyboardViewProps} from './KeyboardView';

const Board3D = lazy(() => import('./Board3D'));
const KEY = 'my-via-view';

export type BoardProps = KeyboardViewProps & {
  light?: Light;
  animateLight?: boolean;
  /** Đổi giá trị này thì các phím nhún một lượt */
  wave?: number;
};

export function Board({controls, ...props}: BoardProps & {controls?: ReactNode}) {
  const theme = useTheme();
  // Màn hình hẹp mặc định 2D: phím 3D quá nhỏ để chạm
  const [is3D, set3D] = useState(() => {
    const saved = localStorage.getItem(KEY);
    return saved ? saved === '3d' : innerWidth > 800;
  });
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState(0);
  const choose = (on: boolean) => {
    localStorage.setItem(KEY, on ? '3d' : '2d');
    set3D(on);
  };
  const flat = <KeyboardView {...props} />;
  const show3D = is3D && !failed;
  return (
    <section className="stage">
      <div className="toolbar">
        <div className="toolbar-main">{controls}</div>
        <div className="segmented" role="group" aria-label="Kiểu hiển thị">
          {show3D && (
            <button type="button" className="ghost" onClick={() => setView(view + 1)} title="Kéo chuột để xoay bàn phím">
              <RotateCcw size={16} /> Góc nhìn gốc
            </button>
          )}
          <button type="button" aria-pressed={!show3D} onClick={() => choose(false)}>
            <Square size={16} /> 2D
          </button>
          <button type="button" aria-pressed={show3D} disabled={failed} onClick={() => choose(true)}>
            <Box size={16} /> 3D
          </button>
        </div>
      </div>
      {show3D ? (
        <Suspense fallback={flat}>
          <Board3D {...props} theme={theme} view={view} onFail={() => setFailed(true)} />
        </Suspense>
      ) : (
        flat
      )}
      {failed && <p className="muted center">Trình duyệt này không mở được WebGL nên chỉ có bản 2D.</p>}
    </section>
  );
}
