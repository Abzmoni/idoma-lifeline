import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import MapIcon from './MapIcon';
import { useI18n } from '../i18n';
import { markGuideSeen } from '../guideState';

// A five-step walk through the map for someone using it for the first time, possibly in distress:
// one idea per step, large text, and the real button lit up on screen so there is nothing to imagine.
// Each step lists selectors for the element it points at; the first one visible on this screen size is used.
const STEPS = [
  { id: 'need', icon: 'shelter', targets: ['.need-filters'] },
  { id: 'search', icon: 'search', targets: ['.place-search'] },
  { id: 'locate', icon: 'location', targets: ['.locate-control'] },
  { id: 'report', icon: 'report', targets: ['.report-action', '.mobile-map-nav button[aria-label^="+ Report"]'] },
  { id: 'done', icon: 'phone', targets: [] },
];

const visible = selector => [...document.querySelectorAll(selector)].find(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; });

export default function GuideTour({ onClose }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0), [rect, setRect] = useState(null);
  const next = useRef(null);
  const step = STEPS[index], last = index === STEPS.length - 1;

  useLayoutEffect(() => {
    const measure = () => {
      const el = step.targets.map(visible).find(Boolean);
      setRect(el ? el.getBoundingClientRect() : null);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);
  useEffect(() => { next.current?.focus(); }, [index]);
  useEffect(() => {
    const key = event => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight' && !last) setIndex(i => i + 1);
      if (event.key === 'ArrowLeft' && index > 0) setIndex(i => i - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const close = () => { markGuideSeen(); onClose(); };

  // Put the card on the opposite half of the screen from the lit-up button, so it never covers it.
  const below = !rect || rect.top + rect.height / 2 < window.innerHeight / 2;
  const pad = 6;
  return <div className="guide-layer" role="dialog" aria-modal="true" aria-labelledby="guide-title" aria-describedby="guide-body">
    {rect ? <div className="guide-spotlight" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} /> : <div className="guide-dim" />}
    <section className={'guide-card ' + (below ? 'at-bottom' : 'at-top')}>
      <div className="guide-top">
        <span className="guide-step">{t('guide.count', { n: index + 1, total: STEPS.length })}</span>
        <button className="guide-skip" onClick={close}>{t(last ? 'close' : 'guide.skip')}</button>
      </div>
      <div className="guide-head"><span className="guide-icon"><MapIcon name={step.icon} /></span><h2 id="guide-title">{t(`guide.${step.id}.title`)}</h2></div>
      <p id="guide-body">{t(`guide.${step.id}.body`)}</p>
      {step.id === 'done' && <a className="guide-call" href="tel:112"><MapIcon name="phone" />{t('guide.call112')}</a>}
      <div className="guide-dots" aria-hidden="true">{STEPS.map((s, i) => <i key={s.id} className={i === index ? 'on' : ''} />)}</div>
      <div className="guide-actions">
        {index > 0 && <button onClick={() => setIndex(index - 1)}>{t('guide.back')}</button>}
        <button ref={next} className="primary" onClick={() => last ? close() : setIndex(index + 1)}>{t(last ? 'guide.start' : 'guide.next')}</button>
      </div>
    </section>
  </div>;
}
