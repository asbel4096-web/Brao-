/**
 * محاولات نشر قصة واحدة. الملف الذي رُفع لا يُرفع ثانية عند «إعادة المحاولة»،
 * وما لا تستخدمه القصة يُحذف في النهاية.
 */
export class StorySession<D extends { file: Blob }, M> {
  /** الملف المختار ← وسيطه المرفوع. */
  private sent = new Map<Blob, { media: M; paths: string[] }>();
  /** كل مسار بدأ رفعه. */
  private paths = new Set<string>();
  /** المسارات التي تشير إليها الوثيقة. */
  private used = new Set<string>();
  /** بدأت كتابة الوثيقة ولم يصل ردّ قاطع. */
  saving = false;
  published = false;

  /** يرفع الناقص فقط، بالترتيب. `upload` يسجّل كل مسار قبل رفعه. */
  async send(
    drafts: D[],
    upload: (draft: D, index: number, track: (path: string) => void) => Promise<M>
  ): Promise<M[]> {
    const out: M[] = [];
    for (const [i, draft] of drafts.entries()) {
      let done = this.sent.get(draft.file);
      if (!done) {
        const paths: string[] = [];
        const media = await upload(draft, i, (p) => {
          paths.push(p);
          this.paths.add(p);
        });
        done = { media, paths };
        this.sent.set(draft.file, done);
      }
      out.push(done.media);
    }
    this.used = new Set(drafts.flatMap((d) => this.sent.get(d.file)!.paths));
    return out;
  }

  /**
   * عند الإغلاق أو بعد النشر: يحذف ما لا تستخدمه القصة. إن لم يُعرف هل حُفظت
   * القصة (انقطع الرد)، تبقى ملفاتها.
   */
  async discard(exists: () => Promise<boolean>, remove: (path: string) => Promise<unknown>): Promise<void> {
    let keep = this.published;
    if (!keep && this.saving) keep = await exists().catch(() => true);
    for (const p of Array.from(this.paths)) {
      if (keep && this.used.has(p)) continue;
      this.paths.delete(p);
      await remove(p).catch(() => undefined);
    }
  }
}
