import React, { Suspense } from 'react';

const Ch1ComplexityViz = React.lazy(() => import('./Ch1ComplexityViz').then((m) => ({ default: m.Ch1ComplexityViz })));
const Ch2LruLinkedListViz = React.lazy(() => import('./Ch2LruLinkedListViz').then((m) => ({ default: m.Ch2LruLinkedListViz })));
const Ch3DequeStackViz = React.lazy(() => import('./Ch3DequeStackViz').then((m) => ({ default: m.Ch3DequeStackViz })));
const Ch4KmpSearchViz = React.lazy(() => import('./Ch4KmpSearchViz').then((m) => ({ default: m.Ch4KmpSearchViz })));
const Ch5TreeRecursionViz = React.lazy(() => import('./Ch5TreeRecursionViz').then((m) => ({ default: m.Ch5TreeRecursionViz })));
const Ch6GraphBfsViz = React.lazy(() => import('./Ch6GraphBfsViz').then((m) => ({ default: m.Ch6GraphBfsViz })));
const Ch7BPlusIndexViz = React.lazy(() => import('./Ch7BPlusIndexViz').then((m) => ({ default: m.Ch7BPlusIndexViz })));
const Ch8SortHeapViz = React.lazy(() => import('./Ch8SortHeapViz').then((m) => ({ default: m.Ch8SortHeapViz })));

interface VisualizerHostProps {
  vizId: string;
}

export const VisualizerHost: React.FC<VisualizerHostProps> = ({ vizId }) => {
  const renderViz = () => {
    switch (vizId) {
      case 'ch1':
        return <Ch1ComplexityViz />;
      case 'ch2':
        return <Ch2LruLinkedListViz />;
      case 'ch3':
        return <Ch3DequeStackViz />;
      case 'ch4':
        return <Ch4KmpSearchViz />;
      case 'ch5':
        return <Ch5TreeRecursionViz />;
      case 'ch6':
        return <Ch6GraphBfsViz />;
      case 'ch7':
        return <Ch7BPlusIndexViz />;
      case 'ch8':
        return <Ch8SortHeapViz />;
      default:
        return <Ch1ComplexityViz />;
    }
  };

  return (
    <div className="viz-stage">
      <Suspense
        fallback={
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            正在按需加载本章节交互式分步仿真器…
          </div>
        }
      >
        {renderViz()}
      </Suspense>
    </div>
  );
};
