import { Injectable, NotFoundException } from '@nestjs/common';

export interface PodConfig {
  podId: string;
  appUrl: string;
  dbHost: string;
  redisUrl: string;
}

@Injectable()
export class SortingHatService {
  private readonly podConfigs: Record<string, PodConfig> = {
    'pod-1': {
      podId: 'pod-1',
      appUrl: 'http://localhost:3001',
      dbHost: 'localhost',
      redisUrl: 'redis://localhost:6379',
    },
    'pod-2': {
      podId: 'pod-2',
      appUrl: 'http://localhost:3002',
      dbHost: 'localhost',
      redisUrl: 'redis://localhost:6380',
    },
  };

  // storeId → podId maping
  private readonly storeToPod: Record<string, string> = {
    'store-flash': 'pod-1',
    'store-a': 'pod-1',
    'store-normal': 'pod-2',
    'store-b': 'pod-2',
  };

  getPodForStore(storeId: string): PodConfig {
    const podId = this.storeToPod[storeId];
    if (!podId)
      throw new NotFoundException(`No pod assigned for store ${storeId}`);
    return this.podConfigs[podId];
  }

  getAllPods(): PodConfig[] {
    return Object.values(this.podConfigs);
  }

  // Assign pod for new store
  assignPod(storeId: string): string {
    if (this.storeToPod[storeId]) return this.storeToPod[storeId];
    const counts: Record<string, number> = {};
    for (const pod of Object.keys(this.podConfigs)) counts[pod] = 0;
    for (const pod of Object.values(this.storeToPod)) counts[pod]++;

    const leastLoaded = Object.entries(counts).sort(
      (a, b) => a[1] - b[1],
    )[0][0];
    this.storeToPod[storeId] = leastLoaded;
    return leastLoaded;
  }
}
