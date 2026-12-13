export type AudioConsumerId =
  | 'MAIN_PLAYER'
  | 'DROPDOWN_DROP_PREVIEW'
  | 'STUDIO_VIDEO_PREVIEW'
  | 'STUDIO_RECORDING_DROP'
  | 'SOCIAL_INLINE_PREVIEW'
  | 'STORY_STATUS_VIEWER'
  | 'VOICE_NOTE_PLAYER'
  | 'ADMIN_UPLOAD_PREVIEW';

interface RegisteredConsumer {
  instanceKey: string;
  consumerId: AudioConsumerId;
  onForceStop: () => void;
}

/**
 * Coordinateur audio global anti-collision :
 * - Chaque instance montée reçoit un `instanceKey` unique (zéro écrasement entre 2 cartes/composants)
 * - Chaque `claim()` incrémente un `generationToken` monotone que les hooks async vérifient APRÈS tout `await`
 *   pour garantir qu'il est mathématiquement impossible d'avoir deux pistes audibles en même temps.
 */
class GlobalAudioCoordinator {
  private activeConsumer: AudioConsumerId | null = null;
  private activeInstanceKey: string | null = null;
  private generation = 0;
  private seq = 0;
  private handlers = new Map<string, RegisteredConsumer>();

  register(id: AudioConsumerId, onForceStop: () => void): () => void {
    const instanceKey = `${id}#${++this.seq}`;
    this.handlers.set(instanceKey, { instanceKey, consumerId: id, onForceStop });
    return () => {
      this.handlers.delete(instanceKey);
      if (this.activeInstanceKey === instanceKey) {
        this.activeInstanceKey = null;
        this.activeConsumer = null;
      }
    };
  }

  /**
   * Réclame l'exclusivité audio et renvoie un jeton de génération monotone.
   * Tout code asynchrone (ex. fetch / IndexedDB) DOIT vérifier `isGenerationActive(token)` avant `.play()`.
   */
  claim(id: AudioConsumerId, instanceKey?: string): number {
    this.generation += 1;
    const token = this.generation;

    this.handlers.forEach((entry) => {
      const isSelf = instanceKey
        ? entry.instanceKey === instanceKey
        : entry.consumerId === id;
      if (!isSelf) {
        try {
          entry.onForceStop();
        } catch {
          // Ignore handler cleanup failure
        }
      }
    });

    this.activeConsumer = id;
    this.activeInstanceKey = instanceKey ?? null;
    return token;
  }

  isGenerationActive(token: number): boolean {
    return this.generation === token;
  }

  release(id: AudioConsumerId, instanceKey?: string): void {
    const matches = instanceKey
      ? this.activeInstanceKey === instanceKey
      : this.activeConsumer === id;
    if (matches) {
      this.activeConsumer = null;
      this.activeInstanceKey = null;
    }
  }

  forceStopAll(): void {
    this.generation += 1;
    this.handlers.forEach((entry) => {
      try {
        entry.onForceStop();
      } catch {
        // Ignore handler cleanup failure
      }
    });
    this.activeConsumer = null;
    this.activeInstanceKey = null;
  }

  getActiveConsumer(): AudioConsumerId | null {
    return this.activeConsumer;
  }
}

export const globalAudioCoordinator = new GlobalAudioCoordinator();
