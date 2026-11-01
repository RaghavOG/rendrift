'use client';

import React from 'react';
import { PublicVideoFeed } from '../../components/PublicVideoFeed';

export default function ExplorePage() {
  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <PublicVideoFeed />
    </div>
  );
}
