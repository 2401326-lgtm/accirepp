import { Component, ViewChild, ElementRef, OnDestroy, OnInit } from '@angular/core';
import { ApiService } from '../services/api.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent {
  private readonly maxPhotoDimension = 1280;
  private readonly photoQuality = 0.75;
  private readonly duplicateSubmitWindowMs = 4000;
  private readonly reportPhotoBackupStorageKey = 'accirepp_report_photos';
  private readonly reportPhotoEntriesStorageKey = 'accirepp_report_photo_entries';
  private readonly lastSubmissionEventStorageKey = 'accirepp_last_submission_event';
  private lastSubmitSignature = '';
  private lastSubmitAt = 0;

  accident = {
    reporterName: '',
    date: '',
    location: '',
    description: '',
    injury: '',
    vehicleType: '',
    photo: ''
  };

  imagePreview: string | ArrayBuffer | null = null;
  mediaStream: MediaStream | null = null;
  isSubmitting = false;
  isPhotoProcessing = false;
  @ViewChild('video') videoRef!: ElementRef<HTMLVideoElement>;

  constructor(private api: ApiService) {}

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];

    if (file) {
      this.isPhotoProcessing = true;
      const reader = new FileReader();

      reader.onload = async () => {
        const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawDataUrl) {
          this.isPhotoProcessing = false;
          return;
        }

        const optimizedDataUrl = await this.optimizePhoto(rawDataUrl);
        this.imagePreview = optimizedDataUrl;
        this.accident.photo = optimizedDataUrl;
        this.isPhotoProcessing = false;
      };

      reader.onerror = () => {
        this.isPhotoProcessing = false;
      };

      reader.readAsDataURL(file);
    }
  }

  async startCamera(): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert('Camera not supported in this browser');
      return;
    }

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      const v = this.videoRef?.nativeElement;
      if (v) {
        v.srcObject = this.mediaStream;
        await v.play();
        await this.waitForVideoDimensions(v);
      }
    } catch (err) {
      console.error('Camera error', err);
      alert('Unable to access camera');
      this.mediaStream = null;
    }
  }

  stopCamera(): void {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }
    const v = this.videoRef?.nativeElement;
    if (v) {
      v.pause();
      try { v.srcObject = null; } catch {}
    }
  }

  async captureFromCamera(): Promise<void> {
    const v = this.videoRef?.nativeElement;
    if (!v || !this.mediaStream) return;

    await this.waitForVideoDimensions(v);

    const sourceWidth = v.videoWidth;
    const sourceHeight = v.videoHeight;
    if (!sourceWidth || !sourceHeight) {
      alert('Camera is not ready yet. Please try Capture again in a moment.');
      return;
    }

    const dimensions = this.getScaledDimensions(sourceWidth, sourceHeight, this.maxPhotoDimension);
    const canvas = document.createElement('canvas');
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', this.photoQuality);
    this.imagePreview = dataUrl;
    this.accident.photo = dataUrl;
  }

  ngOnDestroy(): void {
    this.stopCamera();
  }

  ngOnInit(): void {
    // always set the report date to today's date and prevent user selection
    this.accident.date = new Date().toISOString().slice(0, 10);

    // try to set reporter name from current logged-in user
    const current = localStorage.getItem('accirepp_current');
    if (current) {
      this.accident.reporterName = current;
    } else {
      // fallback: if there's exactly one registered user, use that username (migrated or single-user)
      const rawList = localStorage.getItem('accirepp_users');
      if (rawList) {
        try {
          const list = JSON.parse(rawList) as Array<{ username?: string }>;
          if (list && list.length === 1 && list[0].username) {
            this.accident.reporterName = list[0].username;
          }
        } catch { }
      } else {
        // legacy single-user storage fallback
        const stored = localStorage.getItem('accirepp_user');
        if (stored) {
          try {
            const u = JSON.parse(stored) as { username?: string };
            if (u && u.username) this.accident.reporterName = u.username;
          } catch { }
        }
      }
    }
  }

  submitReport(): void {
    if (this.isSubmitting) {
      return;
    }

    if (this.isPhotoProcessing) {
      alert('Photo is still processing. Please wait a moment and submit again.');
      return;
    }

    // ensure reporterName comes from logged-in user (do not trust manual input)
    const currentReporter = localStorage.getItem('accirepp_current') || (() => {
      // if only one user registered, use that username; otherwise try legacy single-user key
      const rawList = localStorage.getItem('accirepp_users');
      if (rawList) {
        try {
          const list = JSON.parse(rawList) as Array<{ username?: string }>;
          if (list && list.length === 1) return list[0].username || null;
        } catch { }
      }
      const s = localStorage.getItem('accirepp_user');
      if (!s) return null;
      try { return (JSON.parse(s) as { username?: string }).username || null; } catch { return null; }
    })();

    const report = {
      reporterName: currentReporter || this.accident.reporterName || 'Anonymous',
      date: new Date().toISOString().slice(0,10),
      location: this.accident.location || '',
      description: this.accident.description || '',
      injury: this.accident.injury || '',
      vehicleType: this.accident.vehicleType || '',
      photo: this.accident.photo || '',
      submittedAt: new Date().toISOString()
    };

    if (!report.photo && this.imagePreview && typeof this.imagePreview === 'string') {
      report.photo = this.imagePreview;
    }

    this.savePhotoBackup(report);

    const submitSignature = this.getSubmitSignature(report);
    const now = Date.now();
    const isLikelyDuplicate = this.lastSubmitSignature === submitSignature && (now - this.lastSubmitAt) < this.duplicateSubmitWindowMs;
    if (isLikelyDuplicate) {
      alert('This report was just submitted. Please wait a moment before submitting again.');
      return;
    }

    this.isSubmitting = true;
    this.lastSubmitSignature = submitSignature;
    this.lastSubmitAt = now;

    this.api.submitReport(report).subscribe({
      next: (res) => {
        const isSuccess =
          res?.success === true ||
          typeof res?.id === 'number' ||
          typeof res?.insertId === 'number' ||
          (typeof res?.message === 'string' && /saved successfully|success/i.test(res.message));

        if (isSuccess) {
          this.cacheReportLocally(report);
          this.broadcastSubmissionEvent(report);
          alert('Accident Report Submitted Successfully!');
          this.accident = { reporterName: currentReporter || '', date: new Date().toISOString().slice(0,10), location: '', description: '', injury: '', vehicleType: '', photo: '' };
          this.imagePreview = null;
          this.isSubmitting = false;
          return;
        }

        this.saveReportLocally(report, 'Saved locally (server returned unexpected response)');
        this.isSubmitting = false;
      },
      error: () => {
        this.saveReportLocally(report, 'Saved locally (server unavailable)');
        this.isSubmitting = false;
      }
    });
  }

  private getSubmitSignature(report: Record<string, string>): string {
    return [
      report['reporterName'] || '',
      report['date'] || '',
      report['location'] || '',
      report['description'] || '',
      report['injury'] || '',
      report['vehicleType'] || '',
      report['photo'] || ''
    ].join('|');
  }

  private saveReportLocally(report: Record<string, string>, message: string): void {
    this.cacheReportLocally(report);
    this.broadcastSubmissionEvent(report);
    alert(message);
  }

  private broadcastSubmissionEvent(report: Record<string, string>): void {
    const payload = {
      reporterName: report['reporterName'] || 'Anonymous',
      location: report['location'] || '',
      description: report['description'] || '',
      submittedAt: report['submittedAt'] || new Date().toISOString(),
      eventAt: Date.now()
    };

    localStorage.setItem(this.lastSubmissionEventStorageKey, JSON.stringify(payload));
  }

  private cacheReportLocally(report: Record<string, string>): void {
    const raw = localStorage.getItem('accirepp_reports') || '[]';
    const list = JSON.parse(raw) as Array<Record<string, string>>;
    const keyFor = (item: Record<string, string>): string => this.getCacheReportKey(item);
    const reportKey = keyFor(report);
    const existingIndex = list.findIndex((item) => keyFor(item) === reportKey);

    if (existingIndex >= 0) {
      const existing = list[existingIndex];
      list[existingIndex] = {
        ...existing,
        ...report,
        photo: report['photo'] || existing['photo'] || ''
      };
    } else {
      list.push(report);
    }

    try {
      localStorage.setItem('accirepp_reports', JSON.stringify(list));
    } catch {
      // Storage quota exceeded — keep reports but strip photos to free space
      try {
        const stripped = list.map((item) => ({ ...item, photo: '' }));
        localStorage.setItem('accirepp_reports', JSON.stringify(stripped));
      } catch { /* storage completely full, backup entries will be the fallback */ }
    }
  }

  private removeCachedLocalReport(report: Record<string, string>): void {
    const raw = localStorage.getItem('accirepp_reports') || '[]';
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return;
    }

    const list = parsed.filter((item): item is Record<string, string> => !!item && typeof item === 'object');
    const reportKey = this.getCacheReportKey(report);
    const filtered = list.filter((item) => this.getCacheReportKey(item) !== reportKey);
    localStorage.setItem('accirepp_reports', JSON.stringify(filtered));
  }

  private getCacheReportKey(report: Record<string, string>): string {
    return [
      this.normalizeDateKeyPart(report['date']),
      this.normalizeCacheKeyPart(report['location']),
      this.normalizeCacheKeyPart(report['description'])
    ].join('|');
  }

  private normalizeDateKeyPart(value: string | undefined): string {
    const s = (value || '').trim();
    return s.length >= 10 ? s.slice(0, 10).toLowerCase() : s.toLowerCase();
  }

  private getCacheReportKeyWithoutDate(report: Record<string, string>): string {
    return [
      this.normalizeCacheKeyPart(report['location']),
      this.normalizeCacheKeyPart(report['description'])
    ].join('|');
  }

  private saveReportPhotoKey(report: Record<string, string>): void {
    const photo = (report['photo'] || '').trim();
    if (!photo) return;
    const key = this.getCacheReportKey(report);
    const noDateKey = this.getCacheReportKeyWithoutDate(report);
    try {
      const raw = localStorage.getItem(this.reportPhotoBackupStorageKey) || '{}';
      const map = JSON.parse(raw) as Record<string, string>;
      map[key] = photo;
      map[noDateKey] = photo;
      localStorage.setItem(this.reportPhotoBackupStorageKey, JSON.stringify(map));
    } catch { }
  }

  private normalizeCacheKeyPart(value: string | undefined): string {
    return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  private savePhotoBackup(report: Record<string, string>): void {
    const photo = (report['photo'] || '').trim();
    if (!photo) {
      return;
    }

    const key = this.getCacheReportKey(report);
    const fallbackKey = this.getCacheReportKeyWithoutDate(report);
    if (!key) {
      return;
    }

    const backupMap = this.getPhotoBackupMap();
    backupMap[key] = photo;
    if (fallbackKey) {
      backupMap[fallbackKey] = photo;
    }
    localStorage.setItem(this.reportPhotoBackupStorageKey, JSON.stringify(backupMap));
    this.savePhotoBackupEntry(report, photo);
  }

  private savePhotoBackupEntry(report: Record<string, string>, photo: string): void {
    const entries = this.getPhotoBackupEntries();
    const entry = {
      reporterName: this.normalizeCacheKeyPart(report['reporterName']),
      date: this.normalizeCacheKeyPart(report['date']),
      location: this.normalizeCacheKeyPart(report['location']),
      description: this.normalizeCacheKeyPart(report['description']),
      photo,
      submittedAt: Date.now()
    };

    const dedupeKey = `${entry.date}|${entry.location}|${entry.description}`;
    const existingIndex = entries.findIndex((item) => `${item.date}|${item.location}|${item.description}` === dedupeKey);
    if (existingIndex >= 0) {
      entries[existingIndex] = entry;
    } else {
      entries.push(entry);
    }

    const trimmed = entries
      .sort((a, b) => b.submittedAt - a.submittedAt)
      .slice(0, 100);

    localStorage.setItem(this.reportPhotoEntriesStorageKey, JSON.stringify(trimmed));
  }

  private getPhotoBackupEntries(): Array<{ reporterName: string; date: string; location: string; description: string; photo: string; submittedAt: number }> {
    try {
      const parsed = JSON.parse(localStorage.getItem(this.reportPhotoEntriesStorageKey) || '[]') as unknown;
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .filter((item): item is { reporterName?: unknown; date?: unknown; location?: unknown; description?: unknown; photo?: unknown; submittedAt?: unknown } => !!item && typeof item === 'object')
        .map((item) => ({
          reporterName: typeof item.reporterName === 'string' ? item.reporterName : '',
          date: typeof item.date === 'string' ? item.date : '',
          location: typeof item.location === 'string' ? item.location : '',
          description: typeof item.description === 'string' ? item.description : '',
          photo: typeof item.photo === 'string' ? item.photo : '',
          submittedAt: typeof item.submittedAt === 'number' ? item.submittedAt : 0
        }))
        .filter((item) => !!item.photo);
    } catch {
      return [];
    }
  }

  private getPhotoBackupMap(): Record<string, string> {
    try {
      const parsed = JSON.parse(localStorage.getItem(this.reportPhotoBackupStorageKey) || '{}') as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {};
      }

      const entries = Object.entries(parsed as Record<string, unknown>)
        .filter((entry): entry is [string, string] => typeof entry[0] === 'string' && typeof entry[1] === 'string');
      return Object.fromEntries(entries);
    } catch {
      return {};
    }
  }

  private async optimizePhoto(sourceDataUrl: string): Promise<string> {
    const image = await this.loadImage(sourceDataUrl);
    if (!image) {
      return sourceDataUrl;
    }

    const dimensions = this.getScaledDimensions(image.width, image.height, this.maxPhotoDimension);
    const canvas = document.createElement('canvas');
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;

    const context = canvas.getContext('2d');
    if (!context) {
      return sourceDataUrl;
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', this.photoQuality);
  }

  private getScaledDimensions(width: number, height: number, maxSize: number): { width: number; height: number } {
    const longestSide = Math.max(width, height);
    if (longestSide <= maxSize) {
      return { width, height };
    }

    const scale = maxSize / longestSide;
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale))
    };
  }

  private loadImage(sourceDataUrl: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = sourceDataUrl;
    });
  }

  private waitForVideoDimensions(video: HTMLVideoElement): Promise<void> {
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (): void => {
        if (settled) {
          return;
        }

        settled = true;
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('canplay', onReady);
        resolve();
      };

      const onReady = (): void => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          finish();
        }
      };

      video.addEventListener('loadedmetadata', onReady, { once: true });
      video.addEventListener('canplay', onReady, { once: true });

      setTimeout(finish, 1200);
    });
  }

}
