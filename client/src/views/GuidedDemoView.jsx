import { useEffect, useState } from 'react';
import NexusScene from '../components/three/NexusScene.jsx';
import { CATEGORY_ORDER } from '../components/three/threeData.js';

const STEPS = [
  {
    eyebrow: '01 / THE CHALLENGE',
    title: 'A single signal rarely tells the whole story.',
    body: 'Operational risk can emerge when separate conditions overlap in the same place and time. Looking at each signal alone can hide the larger pattern.',
    visual: 'signal',
    active: [],
    counts: { equipment: 1, activity: 0, environmental: 0 },
    score: 30,
  },
  {
    eyebrow: '02 / THE SIGNALS',
    title: 'Three dimensions. One operational picture.',
    body: 'NEXUS evaluates equipment, activity and environmental signals, while keeping each category visible and explainable.',
    visual: 'categories',
    active: ['equipment', 'activity', 'environmental'],
    counts: { equipment: 2, activity: 2, environmental: 2 },
    score: 55,
  },
  {
    eyebrow: '03 / THE CONNECTION',
    title: 'Co-occurrence becomes visible.',
    body: 'When multiple anomalous categories appear in the same zone within the configured window, the engine can identify compound risk. Correlation is not proof of causation.',
    visual: 'connection',
    active: ['equipment', 'activity', 'environmental'],
    counts: { equipment: 4, activity: 3, environmental: 4 },
    score: 100,
  },
  {
    eyebrow: '04 / THE RESPONSE',
    title: 'Evidence first. Supervisor in control.',
    body: 'Explore the incident, inspect timestamped evidence and confidence limitations, then acknowledge, investigate or close through the supervisor workflow.',
    visual: 'response',
    active: ['equipment', 'activity', 'environmental'],
    counts: { equipment: 2, activity: 2, environmental: 2 },
    score: 75,
  },
];

export default function GuidedDemoView({ onNavigate }) {
  const [index, setIndex] = useState(0);
  const [motion, setMotion] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const step = STEPS[index];

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) setMotion(false);
  }, []);

  useEffect(() => {
    setSelectedCategory(null);
  }, [index]);

  return (
    <div className="demo-page nx-demo-page">
      <header>
        <div>
          <small>GUIDED PRODUCT TOUR</small>
          <h1>
            Meet <em>NEXUS.</em>
          </h1>
        </div>
        <div className="nx-demo-header-actions">
          <span>4 CHAPTERS · APPROX. 2 MIN</span>
          <button type="button" onClick={() => setMotion((value) => !value)}>
            {motion ? 'Motion on' : 'Motion reduced'}
          </button>
        </div>
      </header>

      <div className="demo-progress">
        {STEPS.map((entry, entryIndex) => (
          <button
            key={entry.eyebrow}
            className={entryIndex === index ? 'active' : entryIndex < index ? 'done' : ''}
            onClick={() => setIndex(entryIndex)}
            aria-label={`Go to chapter ${entryIndex + 1}`}
          >
            <i />
          </button>
        ))}
      </div>

      <section className="demo-stage nx-demo-stage">
        <div className={`nx-demo-visual visual-${step.visual}`}>
          <NexusScene
            activeCategories={step.active}
            categoryCounts={step.counts}
            riskScore={step.score}
            selectedCategory={selectedCategory}
            onSelectCategory={(category) =>
              setSelectedCategory((current) => (current === category ? null : category))
            }
            variant="compact"
            motion={motion}
            className="nx-demo-scene"
          />
          <div className="nx-demo-visual-overlay">
            <span>CHAPTER {String(index + 1).padStart(2, '0')}</span>
            <div className="nx-demo-pills">
              {CATEGORY_ORDER.map((category) => (
                <button
                  key={category}
                  type="button"
                  className={selectedCategory === category ? 'is-selected' : ''}
                  onClick={() =>
                    setSelectedCategory((current) => (current === category ? null : category))
                  }
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="demo-copy">
          <small>{step.eyebrow}</small>
          <h2>{step.title}</h2>
          <p>{step.body}</p>
          <div className="demo-actions">
            <button
              className="primary-button"
              onClick={() => (index === STEPS.length - 1 ? onNavigate('/') : setIndex((value) => value + 1))}
            >
              {index === STEPS.length - 1 ? 'Enter NEXUS' : 'Continue'} ↗
            </button>
            <button onClick={() => onNavigate('/')}>Skip tour</button>
          </div>
        </div>
      </section>

      <footer>
        <span>CHAPTER {String(index + 1).padStart(2, '0')} / 04</span>
        <div>
          <button disabled={index === 0} onClick={() => setIndex((value) => value - 1)}>
            ← Previous
          </button>
          <button disabled={index === STEPS.length - 1} onClick={() => setIndex((value) => value + 1)}>
            Next →
          </button>
        </div>
      </footer>
    </div>
  );
}
