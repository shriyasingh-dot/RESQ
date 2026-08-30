import type { OfflineActionItem } from "../types";

const QUEUE_STORAGE_KEY = "resq_offline_action_queue";

type SyncListener = (isOnline: boolean, queuedCount: number) => void;

class OfflineSyncEngine {
  private queue: OfflineActionItem[] = [];
  private listeners: Set<SyncListener> = new Set();
  public isOnline: boolean = typeof navigator !== "undefined" ? navigator.onLine : true;
  private isSyncing: boolean = false;

  constructor() {
    this.loadQueue();
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => {
        this.isOnline = true;
        this.notifyListeners();
        this.syncNow();
      });
      window.addEventListener("offline", () => {
        this.isOnline = false;
        this.notifyListeners();
      });
    }
  }

  private loadQueue() {
    try {
      const stored = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (stored) {
        this.queue = JSON.parse(stored);
      }
    } catch (e) {
      console.warn("[OfflineSync] Failed to load queue from storage:", e);
      this.queue = [];
    }
  }

  private saveQueue() {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(this.queue));
      this.notifyListeners();
    } catch (e) {
      console.warn("[OfflineSync] Failed to persist queue:", e);
    }
  }

  public getQueue(): OfflineActionItem[] {
    return [...this.queue];
  }

  public getPendingCount(): number {
    return this.queue.filter((item) => item.status === "PENDING" || item.status === "FAILED").length;
  }

  public queueAction(actionType: "CREATE_INCIDENT" | "UPDATE_STATUS" | "UPDATE_RESPONDER", payload: any): OfflineActionItem {
    const item: OfflineActionItem = {
      client_id: `offline-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      action_type: actionType,
      payload,
      queued_at: new Date().toISOString(),
      status: "PENDING"
    };

    this.queue.push(item);
    this.saveQueue();

    if (this.isOnline) {
      this.syncNow();
    }

    return item;
  }

  public async syncNow(): Promise<{ processed: number; succeeded: number }> {
    if (this.isSyncing || this.queue.length === 0 || !this.isOnline) {
      return { processed: 0, succeeded: 0 };
    }

    this.isSyncing = true;
    const pendingItems = this.queue.filter((i) => i.status === "PENDING" || i.status === "FAILED");
    if (pendingItems.length === 0) {
      this.isSyncing = false;
      return { processed: 0, succeeded: 0 };
    }

    pendingItems.forEach((i) => (i.status = "SYNCING"));
    this.saveQueue();

    try {
      const res = await fetch("http://localhost:8000/api/sync/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actions: pendingItems.map((item) => ({
            client_id: item.client_id,
            action_type: item.action_type,
            payload: item.payload,
            queued_at: item.queued_at
          }))
        })
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      const syncedIds = new Set(
        data.results.filter((r: any) => r.status === "SYNCED").map((r: any) => r.client_id)
      );

      // Remove successfully synced items
      this.queue = this.queue.filter((item) => !syncedIds.has(item.client_id));
      this.saveQueue();

      this.isSyncing = false;
      return { processed: pendingItems.length, succeeded: syncedIds.size };
    } catch (e) {
      console.warn("[OfflineSync] Batch sync failed. Will retry automatically:", e);
      pendingItems.forEach((i) => (i.status = "FAILED"));
      this.saveQueue();
      this.isSyncing = false;
      return { processed: pendingItems.length, succeeded: 0 };
    }
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.isOnline, this.getPendingCount());
    return () => this.listeners.delete(listener);
  }

  private notifyListeners() {
    const count = this.getPendingCount();
    this.listeners.forEach((l) => l(this.isOnline, count));
  }
}

export const offlineSyncEngine = new OfflineSyncEngine();
