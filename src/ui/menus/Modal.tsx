import { useEffect, useRef, type ReactNode } from 'react';
import { AudioEngine } from '../../audio/AudioEngine';
import { CloseIcon } from '../icons';
import { Corners } from '../ornaments';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  footer?: ReactNode;
}

/** Accessible dialog: focus is moved inside, Escape closes, focus returns on close. */
export function Modal({ title, onClose, children, wide, footer }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    AudioEngine.instance.ui('open');
    const first = ref.current?.querySelector<HTMLElement>('button, [href], input, select, [tabindex]:not([tabindex="-1"])');
    first?.focus();
    return () => {
      AudioEngine.instance.ui('close');
      previous?.focus?.();
    };
  }, []);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-[2cqh] backdrop-blur-[2px]" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`panel-engraved rise-in flex max-h-full w-full flex-col ${wide ? 'max-w-[min(1200px,94cqw)]' : 'max-w-[min(760px,92cqw)]'}`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <Corners size="3.6cqh" />
        <div className="flex items-center justify-between gap-4 px-[3cqh] pb-[1.4cqh] pt-[2.4cqh]">
          <h2 className="title-metal text-cq-xl">{title}</h2>
          <button type="button" className="btn btn-ghost" style={{ padding: '0.5em' }} aria-label="Close" onClick={onClose}>
            <CloseIcon size="1.2em" />
          </button>
        </div>
        <div className="divider mx-[3cqh]" />
        <div className="scroll-area min-h-0 flex-1 px-[3cqh] py-[2cqh]">{children}</div>
        {footer && (
          <>
            <div className="divider mx-[3cqh]" />
            <div className="flex flex-wrap items-center justify-end gap-3 px-[3cqh] py-[1.8cqh]">{footer}</div>
          </>
        )}
      </div>
    </div>
  );
}
