import React from 'react';
import { Ch1ComplexityViz } from './Ch1ComplexityViz';
import { Ch2LruLinkedListViz } from './Ch2LruLinkedListViz';
import { Ch3DequeStackViz } from './Ch3DequeStackViz';
import { Ch4KmpSearchViz } from './Ch4KmpSearchViz';
import { Ch5TreeRecursionViz } from './Ch5TreeRecursionViz';
import { Ch6GraphBfsViz } from './Ch6GraphBfsViz';
import { Ch7BPlusIndexViz } from './Ch7BPlusIndexViz';
import { Ch8SortHeapViz } from './Ch8SortHeapViz';

interface VisualizerHostProps {
  vizId: string;
}

export const VisualizerHost: React.FC<VisualizerHostProps> = ({ vizId }) => {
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
