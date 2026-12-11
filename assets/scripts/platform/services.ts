export interface RewardRequest {
  readonly placement: string;
  readonly attemptId: string;
}

export interface ShareRequest {
  readonly levelId: string;
  readonly levelVersion: number;
  readonly steps: number;
}

export interface PlatformServices {
  requestRewardedVideo(request: RewardRequest): Promise<'completed' | 'dismissed' | 'unavailable'>;
  share(request: ShareRequest): Promise<'initiated' | 'unavailable'>;
}

// Baseline builds never surface these actions. The unavailable result is safe to exercise locally.
export const mockServices: PlatformServices = {
  requestRewardedVideo: async () => 'unavailable',
  share: async () => 'unavailable',
};
