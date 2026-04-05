import { Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { ApiService } from '../services/api.service';

export interface Report {
  reporterName: string;
  date: string;
  location: string;
  description: string;
  injury: string;
  vehicleType: string;
  photo: string;
  photoUrl: SafeUrl | string;
  submittedAt: string;
}

@Component({
  selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.css']
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
  private readonly deletedReportsStorageKey = 'accirepp_deleted_reports';
  private readonly reportPhotoBackupStorageKey = 'accirepp_report_photos';
  private readonly reportPhotoEntriesStorageKey = 'accirepp_report_photo_entries';
  private readonly reportsStorageKey = 'accirepp_reports';
  private readonly lastSubmissionEventStorageKey = 'accirepp_last_submission_event';
  private readonly autoRefreshIntervalMs = 10000;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private notificationTimer: ReturnType<typeof setTimeout> | null = null;
  private dashboardOpenedAt = Date.now();
  private hasLoadedReportsOnce = false;
  private lastObservedSubmissionAt = 0;
  private readonly storageListener = (event: StorageEvent): void => {
    if (event.key === this.lastSubmissionEventStorageKey && event.newValue) {
      this.handleSubmissionEvent(event.newValue);
      return;
    }

    if (event.key === this.reportsStorageKey || event.key === this.reportPhotoEntriesStorageKey || event.key === this.reportPhotoBackupStorageKey) {
      this.loadReports(false);
    }
  };
  adminName = '';
  reports: Report[] = [];
  selectedPhoto: SafeUrl | string | null = null;
  selectedReport: Report | null = null;
  searchQuery = '';
  isLoading = true;
  notificationMessage = '';
  showNotification = false;

  constructor(private router: Router, private api: ApiService, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    const admin = localStorage.getItem('accirepp_admin_current');
    if (!admin) {
      this.router.navigate(['/admin-login']);
      return;
    }
    this.adminName = admin;
    this.dashboardOpenedAt = Date.now();
    this.loadReports();
    this.startAutoRefresh();
    window.addEventListener('storage', this.storageListener);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }

    if (this.notificationTimer) {
      clearTimeout(this.notificationTimer);
      this.notificationTimer = null;
    }

    window.removeEventListener('storage', this.storageListener);
  }

  loadReports(showLoader = true): void {
    if (showLoader) {
      this.isLoading = true;
    }

    this.api.getSubmittedReports().subscribe({
      next: (res) => {
        const apiSource = Array.isArray(res) ? res : (res?.reports || res?.data || []);
        const apiReports = this.normalizeReports(apiSource);
        const localReports = this.normalizeReports(this.getLocalReports());
        const combined = [...apiReports, ...localReports];
        const reportByKey = new Map<string, Report>();

        combined.forEach((report) => {
          const key = this.getReportKey(report);
          const existing = reportByKey.get(key);
          if (!existing) {
            reportByKey.set(key, report);
            return;
          }

          reportByKey.set(key, this.preferRicherReport(existing, report));
        });

        // Build a photo map from local reports using location+description only
        // This bypasses any date format mismatch between client and API
        const localPhotoMap = new Map<string, string>();
        localReports.forEach((r) => {
          if (r.photo) {
            const k = this.getLocationDescKey(r);
            if (!localPhotoMap.has(k)) {
              localPhotoMap.set(k, r.photo);
            }
          }
        });

        // Also scan backup entries (in case main cache had localStorage quota issues)
        this.getPhotoBackupEntries().forEach((entry) => {
          if (entry.photo) {
            const k = `${this.normalizeKeyPart(entry.location)}|${this.normalizeKeyPart(entry.description)}`;
            if (!localPhotoMap.has(k)) {
              localPhotoMap.set(k, this.normalizePhotoValue(entry.photo));
            }
          }
        });

        const deletedKeys = this.getDeletedReportKeys();
        this.reports = Array.from(reportByKey.values())
          .filter((report) => !deletedKeys.has(this.getReportKey(report)))
          .map((report) => {
            if (!report.photo && localPhotoMap.size > 0) {
              const localPhoto = localPhotoMap.get(this.getLocationDescKey(report));
              if (localPhoto) {
                return this.withPhotoUrl({ ...report, photo: localPhoto });
              }
            }
            return this.withPhotoUrl(report);
          });

        this.notifyAboutNewReports(this.reports);
        this.isLoading = false;
      },
      error: () => {
        const deletedKeys = this.getDeletedReportKeys();
        this.reports = this.normalizeReports(this.getLocalReports())
          .filter((report) => !deletedKeys.has(this.getReportKey(report)));
        this.notifyAboutNewReports(this.reports);
        this.isLoading = false;
      }
    });
  }

  private startAutoRefresh(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
    }

    this.refreshTimer = setInterval(() => {
      if (!this.isLoading) {
        this.loadReports(false);
      }
    }, this.autoRefreshIntervalMs);
  }

  private notifyAboutNewReports(nextReports: Report[]): void {
    const latestSubmissionAt = this.getLatestSubmissionTimestamp(nextReports);

    if (!this.hasLoadedReportsOnce) {
      this.hasLoadedReportsOnce = true;
      this.lastObservedSubmissionAt = latestSubmissionAt;
      return;
    }

    if (latestSubmissionAt <= this.lastObservedSubmissionAt) {
      return;
    }

    const newCount = nextReports.filter((report) => {
      const submittedAt = this.toTimestamp(report.submittedAt || report.date);
      return submittedAt > this.lastObservedSubmissionAt && submittedAt >= this.dashboardOpenedAt;
    }).length;

    this.lastObservedSubmissionAt = latestSubmissionAt;

    if (newCount <= 0) {
      return;
    }

    this.showTimedNotification(`${newCount} new report${newCount > 1 ? 's' : ''} submitted.`);
  }

  private handleSubmissionEvent(rawEvent: string): void {
    try {
      const parsed = JSON.parse(rawEvent) as Record<string, unknown>;
      const reporterName = this.getString(parsed['reporterName']) || 'A user';
      const eventAt = typeof parsed['eventAt'] === 'number' ? parsed['eventAt'] : 0;
      if (eventAt > this.lastObservedSubmissionAt) {
        this.lastObservedSubmissionAt = eventAt;
      }
      if (eventAt >= this.dashboardOpenedAt) {
        this.showTimedNotification(`New report submitted by ${reporterName}.`);
      }
    } catch {
      this.showTimedNotification('New report submitted.');
    }

    this.loadReports(false);
  }

  private wasSubmittedAfterDashboardOpened(report: Report): boolean {
    const submittedAt = this.toTimestamp(report.submittedAt || report.date);
    return submittedAt >= this.dashboardOpenedAt;
  }

  private getLatestSubmissionTimestamp(reports: Report[]): number {
    if (reports.length === 0) {
      return 0;
    }

    return reports.reduce((latest, report) => {
      const submittedAt = this.toTimestamp(report.submittedAt || report.date);
      return submittedAt > latest ? submittedAt : latest;
    }, 0);
  }

  private toTimestamp(value: string): number {
    if (!value) {
      return 0;
    }

    const timestamp = Date.parse(value);
    return Number.isNaN(timestamp) ? 0 : timestamp;
  }

  private showTimedNotification(message: string): void {
    this.notificationMessage = message;
    this.showNotification = true;

    if (this.notificationTimer) {
      clearTimeout(this.notificationTimer);
    }

    this.notificationTimer = setTimeout(() => {
      this.showNotification = false;
      this.notificationTimer = null;
    }, 6000);
  }

  dismissNotification(): void {
    this.showNotification = false;
    if (this.notificationTimer) {
      clearTimeout(this.notificationTimer);
      this.notificationTimer = null;
    }
  }

  private getLocalReports(): unknown[] {
    try {
      const parsed = JSON.parse(localStorage.getItem('accirepp_reports') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private normalizeReports(rawReports: unknown): Report[] {
    if (!Array.isArray(rawReports)) {
      return [];
    }

    return rawReports.map((raw) => this.normalizeReport(raw));
  }

  private normalizeReport(raw: unknown): Report {
    const row = (raw && typeof raw === 'object') ? raw as Record<string, unknown> : {};

    const normalized: Report = {
      reporterName: this.getString(row['reporterName']) || this.getString(row['reporter_name']) || this.getString(row['username']) || 'Anonymous',
      date: this.getString(row['date']) || this.getString(row['report_date']) || '',
      location: this.getString(row['location']) || this.getString(row['accident_location']) || '',
      description: this.getString(row['description']) || this.getString(row['accident_description']) || '',
      injury: this.getString(row['injury']) || this.getString(row['injury_details']) || '',
      vehicleType: this.getString(row['vehicleType']) || this.getString(row['vehicle_type']) || '',
      photo: this.normalizePhotoValue(row['photo'] ?? row['photo_url'] ?? row['photoUrl'] ?? row['image'] ?? row['image_data']),
      photoUrl: '',
      submittedAt: this.getString(row['submittedAt']) || this.getString(row['submitted_at']) || this.getString(row['created_at']) || ''
    };

    if (!normalized.photo) {
      normalized.photo = this.getPhotoFromBackup(normalized);
    }

    return this.withPhotoUrl(normalized);
  }

  private preferRicherReport(primary: Report, secondary: Report): Report {
    const primaryScore = this.getReportCompletenessScore(primary);
    const secondaryScore = this.getReportCompletenessScore(secondary);

    if (secondaryScore > primaryScore) {
      return secondary;
    }

    if (this.isBetterPhotoCandidate(primary.photo, secondary.photo)) {
      return this.withPhotoUrl({ ...primary, photo: secondary.photo });
    }

    if (!primary.photo && secondary.photo) {
      return this.withPhotoUrl({ ...primary, photo: secondary.photo });
    }

    return this.withPhotoUrl(primary);
  }

  private withPhotoUrl(report: Report): Report {
    return {
      ...report,
      photoUrl: report.photo ? this.sanitizer.bypassSecurityTrustUrl(report.photo) : ''
    };
  }

  private getReportCompletenessScore(report: Report): number {
    let score = 0;

    if (report.photo) score += 10;
    if (report.injury) score += 2;
    if (report.vehicleType) score += 2;
    if (report.location) score += 1;
    if (report.description) score += 1;
    if (report.date) score += 1;
    if (report.submittedAt) score += 1;

    return score;
  }

  private isBetterPhotoCandidate(currentPhoto: string, nextPhoto: string): boolean {
    if (!nextPhoto) {
      return false;
    }

    if (!currentPhoto) {
      return true;
    }

    const currentLength = currentPhoto.length;
    const nextLength = nextPhoto.length;
    const currentIsDataUrl = currentPhoto.startsWith('data:image/');
    const nextIsDataUrl = nextPhoto.startsWith('data:image/');

    if (!currentIsDataUrl && nextIsDataUrl) {
      return true;
    }

    return nextLength > currentLength * 1.2;
  }

  private getString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
  }

  private normalizePhotoValue(value: unknown): string {
    const bufferPhoto = this.toBufferPhotoValue(value);
    if (bufferPhoto) {
      return this.normalizePhotoValue(bufferPhoto);
    }

    const raw = this.sanitizePhotoText(this.getString(value));
    if (!raw) {
      return '';
    }

    if (/^(null|undefined|none|n\/a)$/i.test(raw)) {
      return '';
    }

    const normalizedPath = raw.replace(/\\/g, '/');

    if (normalizedPath.startsWith('{') && /"type"\s*:\s*"Buffer"/.test(normalizedPath)) {
      try {
        const parsed = JSON.parse(normalizedPath) as unknown;
        const parsedBufferPhoto = this.toBufferPhotoValue(parsed);
        if (parsedBufferPhoto) {
          return this.normalizePhotoValue(parsedBufferPhoto);
        }
      } catch {
      }
    }

    if (normalizedPath.startsWith('data:')) {
      return this.normalizeDataUrl(normalizedPath);
    }

    if (normalizedPath.startsWith('blob:')) {
      return '';
    }

    if (/^https?:\/\//i.test(normalizedPath)) {
      return normalizedPath;
    }

    if (normalizedPath.startsWith('//')) {
      return `http:${normalizedPath}`;
    }

    if (normalizedPath.startsWith('/')) {
      return `http://localhost${normalizedPath}`;
    }

    if (/^localhost(?::\d+)?\//i.test(normalizedPath)) {
      return `http://${normalizedPath}`;
    }

    if (/^www\./i.test(normalizedPath)) {
      return `https://${normalizedPath}`;
    }

    const relativePath = normalizedPath.replace(/^\.\//, '');
    if (relativePath.startsWith('uploads/') || relativePath.startsWith('accirepp_api/') || relativePath.startsWith('assets/')) {
      return `http://localhost/${relativePath}`;
    }

    if (this.isLikelyBase64Image(normalizedPath)) {
      return `data:image/jpeg;base64,${this.normalizeBase64Value(normalizedPath)}`;
    }

    return normalizedPath;
  }

  private isLikelyBase64Image(value: string): boolean {
    const compact = this.normalizeBase64Value(value);
    return compact.length > 100 && /^[A-Za-z0-9+/]+={0,2}$/.test(compact);
  }

  private toBufferPhotoValue(value: unknown): string {
    if (!value || typeof value !== 'object') {
      return '';
    }

    const maybeBuffer = value as { type?: unknown; data?: unknown };
    if (maybeBuffer.type !== 'Buffer' || !Array.isArray(maybeBuffer.data)) {
      return '';
    }

    const bytes = maybeBuffer.data.filter(
      (item): item is number => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 255
    );
    if (bytes.length === 0) {
      return '';
    }

    const decodedText = this.sanitizePhotoText(this.decodeUtf8(bytes));
    if (this.looksLikePhotoText(decodedText)) {
      return decodedText;
    }

    return this.toBinaryDataUrl(bytes);
  }

  private normalizeDataUrl(value: string): string {
    const commaIndex = value.indexOf(',');
    if (commaIndex < 0) {
      return value;
    }

    const header = value.slice(0, commaIndex + 1);
    if (!/;base64/i.test(header)) {
      return value;
    }

    const payload = this.normalizeBase64Value(value.slice(commaIndex + 1));
    return `${header}${payload}`;
  }

  private normalizeBase64Value(value: string): string {
    return value.replace(/ /g, '+').replace(/[\r\n\t]/g, '');
  }

  private sanitizePhotoText(value: string): string {
    let normalized = value.trim();
    if (!normalized) {
      return '';
    }

    const wrappedInDoubleQuotes = normalized.startsWith('"') && normalized.endsWith('"');
    const wrappedInSingleQuotes = normalized.startsWith('\'') && normalized.endsWith('\'');
    if (wrappedInDoubleQuotes || wrappedInSingleQuotes) {
      normalized = normalized.slice(1, -1).trim();
    }

    normalized = normalized.replace(/\\\//g, '/');

    if (/^(data|blob|https?)%3A/i.test(normalized) || /%2F|%3A|%3D/i.test(normalized)) {
      try {
        normalized = decodeURIComponent(normalized);
      } catch {
      }
    }

    return normalized;
  }

  private looksLikePhotoText(value: string): boolean {
    if (!value) {
      return false;
    }

    return value.startsWith('data:')
      || value.startsWith('blob:')
      || /^https?:\/\//i.test(value)
      || value.startsWith('//')
      || value.startsWith('/')
      || value.startsWith('./')
      || value.startsWith('{')
      || value.startsWith('uploads/')
      || value.startsWith('accirepp_api/')
      || this.isLikelyBase64Image(value);
  }

  private decodeUtf8(bytes: number[]): string {
    try {
      return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
    } catch {
      return '';
    }
  }

  private toBinaryDataUrl(bytes: number[]): string {
    let binary = '';
    const chunkSize = 0x8000;
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode(...bytes.slice(index, index + chunkSize));
    }

    return `data:image/jpeg;base64,${btoa(binary)}`;
  }

  get filteredReports(): Report[] {
    if (!this.searchQuery.trim()) return this.reports;
    const q = this.searchQuery.toLowerCase();
    return this.reports.filter(r =>
      (r.reporterName || '').toLowerCase().includes(q) ||
      (r.location || '').toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      (r.vehicleType || '').toLowerCase().includes(q)
    );
  }

  get reportsWithPhotoCount(): number {
    return this.reports.filter((report) => !!report.photo).length;
  }

  openPhoto(report: Report): void {
    this.selectedReport = report;
    this.selectedPhoto = report.photoUrl || report.photo;
  }

  onReportPhotoError(report: Report): void {
    report.photo = '';
    report.photoUrl = '';

    if (this.selectedReport === report) {
      this.closePhoto();
    }
  }

  onModalPhotoError(): void {
    this.closePhoto();
  }

  closePhoto(): void {
    this.selectedPhoto = null;
    this.selectedReport = null;
  }

  deleteReport(index: number): void {
    const reportToDelete = this.filteredReports[index];
    if (!reportToDelete) return;

    const reportKey = this.getReportKey(reportToDelete);
    if (!confirm('Delete this report permanently?')) return;

    this.markReportAsDeleted(reportKey);
    this.reports = this.reports.filter((report) => this.getReportKey(report) !== reportKey);
    this.removeLocalReportByKey(reportKey);
  }

  deleteAllReports(): void {
    const totalReports = this.reports.length;
    if (totalReports === 0) {
      alert('No submitted reports found.');
      return;
    }

    if (!confirm(`Delete all submitted reports (${totalReports})? This cannot be undone.`)) {
      return;
    }

    this.api.deleteAllReports().subscribe({
      next: (res) => {
        const isSuccess = res?.success !== false;
        if (isSuccess) {
          this.clearAllStoredReports();
          alert(res?.message || 'All submitted reports were deleted.');
          return;
        }

        alert(res?.message || 'Failed to delete reports.');
      },
      error: (error) => {
        const message = error?.error?.message || error?.message || 'Server unavailable. Reports were not deleted.';
        alert(message);
      }
    });
  }

  logout(): void {
    localStorage.removeItem('accirepp_admin_current');
    this.router.navigate(['/admin-login']);
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-US', {
        year: 'numeric', month: 'short', day: 'numeric'
      });
    } catch {
      return dateStr;
    }
  }

  private getReportKey(report: Report): string {
    return [
      this.normalizeDateForKey(report.date),
      this.normalizeKeyPart(report.location),
      this.normalizeKeyPart(report.description)
    ].join('|');
  }

  private getReportNotificationKey(report: Report): string {
    return [
      this.getReportKey(report),
      this.normalizeKeyPart(report.reporterName),
      this.normalizeDateForKey(report.submittedAt || report.date)
    ].join('|');
  }

  private getLocationDescKey(report: Report): string {
    return `${this.normalizeKeyPart(report.location)}|${this.normalizeKeyPart(report.description)}`;
  }

  private normalizeDateForKey(value: string): string {
    const s = value.trim();
    return s.length >= 10 ? s.slice(0, 10).toLowerCase() : s.toLowerCase();
  }

  private normalizeKeyPart(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  private getPhotoFromBackup(report: Report): string {
    try {
      const parsed = JSON.parse(localStorage.getItem(this.reportPhotoBackupStorageKey) || '{}') as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return this.findPhotoFromBackupEntries(report);
      }

      const backupMap = parsed as Record<string, unknown>;
      const primaryKey = this.getReportKey(report);
      const fallbackKey = this.getReportKeyWithoutDate(report);
      const primaryBackup = backupMap[primaryKey];
      if (typeof primaryBackup === 'string') {
        return this.normalizePhotoValue(primaryBackup);
      }

      const fallbackBackup = backupMap[fallbackKey];
      if (typeof fallbackBackup === 'string') {
        return this.normalizePhotoValue(fallbackBackup);
      }

      return this.findPhotoFromBackupEntries(report);
    } catch {
      return this.findPhotoFromBackupEntries(report);
    }
  }

  private getReportKeyWithoutDate(report: Report): string {
    return [
      this.normalizeKeyPart(report.location),
      this.normalizeKeyPart(report.description)
    ].join('|');
  }

  private findPhotoFromBackupEntries(report: Report): string {
    const entries = this.getPhotoBackupEntries();
    if (entries.length === 0) {
      return '';
    }

    const normalizedDate = this.normalizeDateForKey(report.date);
    const normalizedLocation = this.normalizeKeyPart(report.location);
    const normalizedDescription = this.normalizeKeyPart(report.description);

    const exact = entries.find((entry) =>
      entry.date === normalizedDate
      && entry.location === normalizedLocation
      && entry.description === normalizedDescription
    );
    if (exact?.photo) {
      return this.normalizePhotoValue(exact.photo);
    }

    const tolerant = entries.find((entry) =>
      entry.location === normalizedLocation
      && (entry.description === normalizedDescription
        || entry.description.includes(normalizedDescription)
        || normalizedDescription.includes(entry.description))
    );

    return tolerant?.photo ? this.normalizePhotoValue(tolerant.photo) : '';
  }

  private getPhotoBackupEntries(): Array<{ date: string; location: string; description: string; photo: string }> {
    try {
      const parsed = JSON.parse(localStorage.getItem(this.reportPhotoEntriesStorageKey) || '[]') as unknown;
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .filter((item): item is { date?: unknown; location?: unknown; description?: unknown; photo?: unknown } => !!item && typeof item === 'object')
        .map((item) => ({
          date: typeof item.date === 'string' ? item.date : '',
          location: typeof item.location === 'string' ? item.location : '',
          description: typeof item.description === 'string' ? item.description : '',
          photo: typeof item.photo === 'string' ? item.photo : ''
        }))
        .filter((item) => !!item.photo);
    } catch {
      return [];
    }
  }

  private getDeletedReportKeys(): Set<string> {
    try {
      const parsed = JSON.parse(localStorage.getItem(this.deletedReportsStorageKey) || '[]');
      if (!Array.isArray(parsed)) {
        return new Set<string>();
      }

      return new Set<string>(parsed.filter((key): key is string => typeof key === 'string' && key.trim().length > 0));
    } catch {
      return new Set<string>();
    }
  }

  private markReportAsDeleted(reportKey: string): void {
    const deletedKeys = this.getDeletedReportKeys();
    deletedKeys.add(reportKey);
    localStorage.setItem(this.deletedReportsStorageKey, JSON.stringify(Array.from(deletedKeys)));
  }

  private removeLocalReportByKey(reportKey: string): void {
    try {
      const parsed = JSON.parse(localStorage.getItem('accirepp_reports') || '[]');
      if (!Array.isArray(parsed)) {
        return;
      }

      const normalized = this.normalizeReports(parsed);
      const filtered = normalized.filter((report) => this.getReportKey(report) !== reportKey);
      localStorage.setItem('accirepp_reports', JSON.stringify(filtered));
    } catch {
    }
  }

  private clearPhotoBackups(): void {
    localStorage.removeItem(this.reportPhotoBackupStorageKey);
    localStorage.removeItem(this.reportPhotoEntriesStorageKey);
  }

  private clearAllStoredReports(): void {
    this.reports = [];
    this.closePhoto();
    this.dismissNotification();
    localStorage.removeItem(this.reportsStorageKey);
    localStorage.removeItem(this.deletedReportsStorageKey);
    this.clearPhotoBackups();
  }
}
