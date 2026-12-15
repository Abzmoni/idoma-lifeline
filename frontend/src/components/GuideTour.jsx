import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import MapIcon from './MapIcon';
import { useI18n } from '../i18n';
import { markGuideSeen } from '../guideState';

// A five-step walk through the map for someone using it for the first time, possibly in distress:
// one idea per step, large text, and the real button lit up on screen so there is nothing to imagine.
// Each step lists selectors for the element it points at; the first one visible on this screen size is used.
const STEPS = [
  { id: 'search', icon: 'search', targets: ['.place-search'] },
  { id: 'need', icon: 'shelter', targets: ['.need-filters'] },
  { id: 'locate', icon: 'location', targets: ['.locate-control'] },
  { id: 'report', icon: 'report', targets: ['.report-action', '.mobile-map-nav .report-button'] },
  { id: 'done', icon: 'phone', targets: [] },
];

const visible = selector => [...document.querySelectorAll(selector)].find(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; });

export default function GuideTour({ onClose }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0), [rect, setRect] = useState(null);
  const next = useRef(null);
  const step = STEPS[index], last = index === STEPS.length - 1;

  const dialog = useRef(null);
  const close = () => { markGuideSeen(); onClose(); };

  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const target = step.targets.map(visible).find(Boolean);
      if (!target) return setRect(null);
      const box = target.getBoundingClientRect();
      // The filter strip includes scroll padding and can span the entire desktop.
      const end = step.id === 'need' ? target.lastElementChild.getBoundingClientRect() : box;
      setRect({
        left: Math.max(5, box.left - 4),
        top: Math.max(5, box.top - 4),
        right: Math.min(window.innerWidth - 5, end.right + 4, box.right + 4),
        bottom: Math.min(window.innerHeight - 5, end.bottom + 4),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    step.targets.forEach(selector => document.querySelectorAll(selector).forEach(el => observer.observe(el)));
    observer.observe(document.querySelector('.map-discovery'));
    window.addEventListener('resize', measure);
    next.current.focus({ preventScroll: true });
    next.current.closest('.guide-card').scrollTop = 0;
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [step]);

  const navigate = event => {
    if (event.key === 'ArrowRight' && !last) setIndex(index + 1);
    if (event.key === 'ArrowLeft' && index > 0) setIndex(index - 1);
  };

  // Reserve space for the target, even in landscape or with enlarged text.
  const space = {};
  if (rect) {
    if (rect.left > 400 && rect.top < 330 && window.innerHeight - rect.bottom < 330) {
      space.right = window.innerWidth - rect.left + 16;
    } else if (rect.top > window.innerHeight - rect.bottom) {
      space.bottom = window.innerHeight - rect.top + 16;
    } else {
      space.top = rect.bottom + 16;
    }
  }
  return createPortal(<dialog ref={dialog} className="guide-layer" onCancel={close} onKeyDown={navigate}
    aria-labelledby="guide-title" aria-describedby="guide-body">
    {rect ? <div className="guide-spotlight" style={{ left: rect.left, top: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top }} /> : <div className="guide-dim" />}
    <div className="guide-space" style={space}>
      <section className="guide-card">
        <div className="guide-top">
          <span className="guide-step">{t('guide.count', { n: index + 1, total: STEPS.length })}</span>
          <button className="guide-skip" onClick={close}>{t(last ? 'close' : 'guide.skip')}</button>
        </div>
        <div className="guide-head" aria-live="polite" aria-atomic="true"><span className="guide-icon"><MapIcon name={step.icon} /></span><h2 id="guide-title">{t(`guide.${step.id}.title`)}</h2></div>
        <p id="guide-body">{t(`guide.${step.id}.body`)}</p>
        {step.id === 'done' && <a className="guide-call" href="tel:112"><MapIcon name="phone" />{t('guide.call112')}</a>}
        <div className="guide-dots" aria-hidden="true">{STEPS.map((s, i) => <i key={s.id} className={i === index ? 'on' : ''} />)}</div>
        <div className="guide-actions">
          {index > 0 && <button onClick={() => setIndex(index - 1)}>{t('guide.back')}</button>}
          <button ref={next} className="primary" onClick={() => last ? close() : setIndex(index + 1)}>{t(last ? 'guide.start' : 'guide.next')}</button>
        </div>
      </section>
    </div>
  </dialog>, document.body);
}
