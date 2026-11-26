function pickShuffled<T>(arr: readonly T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}

// ============================================================================
// STEP 9: LIFE-SERVICE & SURVIVAL INTERACTIVE MECHANICS (CLINIC, COURSE, WELLNESS)
// ============================================================================

export interface ClinicPracticePrompt {
  patientLabel: string;
  complaint: string;
  vitals: {
    tempC: number;
    bpm: number;
    bloodPressure: string;
  };
  checkZones: Array<{ id: string; label: string; finding: string }>;
  treatments: Array<{ id: string; label: string; hint: string }>;
  targetDrops: number;
  bandageNeeded: boolean;
}

const CLINIC_SCENARIOS: Array<{
  patientLabel: string;
  complaint: string;
  vitals: { tempC: number; bpm: number; bloodPressure: string };
  checkZones: Array<{ id: string; label: string; finding: string }>;
  treatments: Array<{ id: string; label: string; hint: string }>;
  correctTreatmentId: string;
  targetDrops: number;
  bandageNeeded: boolean;
}> = [
  {
    patientLabel: 'Pemeriksaan Pasien Mandiri',
    complaint: 'Demam ringan, badan pegal setelah kehujanan di Alun-Alun.',
    vitals: { tempC: 38.6, bpm: 94, bloodPressure: '115/75' },
    checkZones: [
      { id: 'suhu', label: 'Cek Termometer Dahi', finding: 'Suhu 38.6°C (Demam ringan)' },
      { id: 'nadi', label: 'Cek Stetoskop Dada', finding: 'Napas bersih, detak 94 bpm' },
      { id: 'tenggorok', label: 'Cek Tenggorokan', finding: 'Sedikit kemerahan, butuh hidrasi' },
    ],
    treatments: [
      { id: 'antipiretik', label: 'Racik Sirup Penurun Panas', hint: 'Untuk demam > 38°C & radang ringan' },
      { id: 'salep_luka', label: 'Oles Salep Luka Luar', hint: 'Khusus lecet atau tergores kulit' },
      { id: 'antasida', label: 'Suspensi Lambung', hint: 'Khusus nyeri ulu hati & maag' },
    ],
    correctTreatmentId: 'antipiretik',
    targetDrops: 5,
    bandageNeeded: false,
  },
  {
    patientLabel: 'Penanganan Luka & Pemulihan',
    complaint: 'Lutut tergores aspal saat buru-buru mengejar kereta pagi.',
    vitals: { tempC: 36.8, bpm: 88, bloodPressure: '120/80' },
    checkZones: [
      { id: 'luka', label: 'Inspeksi Permukaan Luka', finding: 'Lecet dangkal, bersih dari kerikil' },
      { id: 'suhu', label: 'Cek Suhu Tubuh', finding: 'Normal 36.8°C' },
      { id: 'nadi', label: 'Cek Tekanan Darah', finding: 'Stabil 120/80 mmHg' },
    ],
    treatments: [
      { id: 'antiseptik', label: 'Cairan Antiseptik & Kasa Steril', hint: 'Membersihkan & menutup luka lecet' },
      { id: 'antipiretik', label: 'Sirup Penurun Demam', hint: 'Untuk panas tinggi > 38°C' },
      { id: 'inhaler', label: 'Uap Pernapasan', hint: 'Khusus sesak napas' },
    ],
    correctTreatmentId: 'antiseptik',
    targetDrops: 4,
    bandageNeeded: true,
  },
  {
    patientLabel: 'Pemulihan Energi & Dehidrasi',
    complaint: 'Kepala berkunang-kunang dan keringat dingin habis shift panjang.',
    vitals: { tempC: 36.5, bpm: 102, bloodPressure: '100/68' },
    checkZones: [
      { id: 'tensi', label: 'Manset Tensi Lengan', finding: 'Tekanan agak rendah (100/68)' },
      { id: 'dehidrasi', label: 'Cek Turgor & Bibir', finding: 'Tanda kurang elektrolit ringan' },
      { id: 'nadi', label: 'Monitor Denyut Nadi', finding: 'Nadi cepat 102 bpm' },
    ],
    treatments: [
      { id: 'elektrolit', label: 'Larutan Rehidrasi & Vitamin B', hint: 'Mengembalikan cairan & tekanan darah' },
      { id: 'salep_luka', label: 'Salep Memar', hint: 'Khusus bengkak benturan' },
      { id: 'antipiretik', label: 'Obat Demam', hint: 'Untuk suhu badan tinggi' },
    ],
    correctTreatmentId: 'elektrolit',
    targetDrops: 6,
    bandageNeeded: false,
  },
];

export function generateClinicPracticeTask(packageId: string): {
  prompt: ClinicPracticePrompt;
  secret: Record<string, unknown>;
} {
  const idx =
    packageId === 'rawat_inap' ? 2 : packageId === 'obat' ? 1 : 0;
  const base = CLINIC_SCENARIOS[(idx + Math.floor(Math.random() * CLINIC_SCENARIOS.length)) % CLINIC_SCENARIOS.length];
  const dropsOffset = Math.floor(Math.random() * 3) - 1; // -1..+1 variation
  const targetDrops = Math.max(3, Math.min(8, base.targetDrops + dropsOffset));

  return {
    prompt: {
      patientLabel: base.patientLabel,
      complaint: base.complaint,
      vitals: base.vitals,
      checkZones: base.checkZones,
      treatments: pickShuffled(base.treatments),
      targetDrops,
      bandageNeeded: base.bandageNeeded,
    },
    secret: {
      expectedTreatmentId: base.correctTreatmentId,
      targetDrops,
      bandageNeeded: base.bandageNeeded,
      zoneIds: base.checkZones.map((z) => z.id),
    },
  };
}

export function gradeClinicPractice(
  secret: Record<string, unknown>,
  submission: Record<string, unknown> | undefined
): { score: number; bonusHealth: number; bonusMood: number } {
  if (!submission || Object.keys(submission).length === 0) {
    return { score: 0, bonusHealth: 0, bonusMood: 0 };
  }

  const zoneIds = Array.isArray(secret.zoneIds) ? (secret.zoneIds as string[]) : [];
  const checkedZones = Array.isArray(submission.checkedZones)
    ? new Set(submission.checkedZones.map(String))
    : new Set<string>();
  const checkAcc =
    zoneIds.length > 0 ? zoneIds.filter((id) => checkedZones.has(id)).length / zoneIds.length : 1;

  const expectedTx = String(secret.expectedTreatmentId || '');
  const chosenTx = String(submission.treatmentId || '');
  const txAcc = expectedTx && chosenTx === expectedTx ? 1 : 0;

  const targetDrops = Number(secret.targetDrops || 5);
  const measuredDrops = Number(submission.measuredDrops ?? -1);
  const dropDiff = Math.abs(measuredDrops - targetDrops);
  const dropAcc = dropDiff === 0 ? 1 : dropDiff === 1 ? 0.6 : 0;

  const bandageNeeded = Boolean(secret.bandageNeeded);
  const stabilized = Boolean(submission.stabilized);
  const careAcc = !bandageNeeded || stabilized ? 1 : 0.25;

  const score = Math.max(
    0,
    Math.min(100, Math.round(checkAcc * 25 + txAcc * 35 + dropAcc * 25 + careAcc * 15))
  );

  if (score >= 80) {
    return { score, bonusHealth: 10, bonusMood: 5 };
  }
  if (score >= 50) {
    return { score, bonusHealth: 5, bonusMood: 3 };
  }
  return { score, bonusHealth: 0, bonusMood: 0 };
}

export interface CourseDrillPrompt {
  skillKey: 'komunikasi' | 'hitung' | 'fisik' | 'teknis';
  title: string;
  instructions: string;
  // komunikasi
  dialogueRounds?: Array<{
    id: string;
    citizenLine: string;
    moodHint: string;
    responses: Array<{ id: string; label: string }>;
  }>;
  // hitung
  tallyOrders?: Array<{
    id: string;
    receiptLabel: string;
    targetAmount: number;
  }>;
  // fisik
  requiredReps?: number;
  // teknis
  gearTargets?: Array<{
    id: string;
    label: string;
    initialAngle: number;
    targetAngle: number;
  }>;
}

const KOMUNIKASI_DRILLS = [
  {
    id: 'k1',
    citizenLine: 'Pembeli pasar mengeluh harga cabai naik pagi ini.',
    moodHint: 'Tunjukkan empati & jelaskan stok panen dengan ramah.',
    correctId: 'ok',
    responses: [
      { id: 'ok', label: 'Senyum ramah: "Muhun Bu, stok lagi tipis, ini saya pilihkan yang paling segar."' },
      { id: 'w1', label: 'Ketus: "Kalau mahal tidak usah beli di lapak saya."' },
      { id: 'w2', label: 'Diam saja sambil main HP.' },
    ],
  },
  {
    id: 'k2',
    citizenLine: 'Warga baru bingung mencari arah ke Puskesmas Cicalengka.',
    moodHint: 'Beri arahan jelas dengan sopan santun khas Sunda.',
    correctId: 'ok',
    responses: [
      { id: 'ok', label: 'Tunjuk arah jelas: "Mangga lurus ke barat Alun-Alun, sebelah kiri jalan."' },
      { id: 'w1', label: 'Menjawab asal: "Cari sendiri saja di peta."' },
      { id: 'w2', label: 'Mengalihkan pembicaraan ke topik lain.' },
    ],
  },
  {
    id: 'k3',
    citizenLine: 'Rekan shift terlambat 5 menit karena jalan macet di pertigaan.',
    moodHint: 'Tetap tenang dan koordinasikan serah terima tugas.',
    correctId: 'ok',
    responses: [
      { id: 'ok', label: 'Koordinasi tenang: "Tidak apa-apa Kang, ini catatan kasir saya bantu oper."' },
      { id: 'w1', label: 'Langsung memarahi di depan pelanggan.' },
      { id: 'w2', label: 'Meninggalkan meja kerja tanpa pesan.' },
    ],
  },
];

export function generateCourseDrillTask(skillKey: string): {
  prompt: CourseDrillPrompt;
  secret: Record<string, unknown>;
} {
  if (skillKey === 'komunikasi') {
    const picked = pickShuffled(KOMUNIKASI_DRILLS);
    return {
      prompt: {
        skillKey: 'komunikasi',
        title: 'Praktik Tata Krama & Negosiasi Warga',
        instructions: 'Pilih respons komunikasi paling tepat untuk 3 situasi warga Cicalengka!',
        dialogueRounds: picked.map((d) => ({
          id: d.id,
          citizenLine: d.citizenLine,
          moodHint: d.moodHint,
          responses: pickShuffled(d.responses),
        })),
      },
      secret: {
        skillKey: 'komunikasi',
        correctIds: picked.map((d) => d.correctId),
      },
    };
  }

  if (skillKey === 'hitung') {
    const pool = [14_500, 18_000, 23_500, 27_000, 31_500, 16_500];
    const amounts = pickShuffled(pool).slice(0, 3);
    const tallyOrders = amounts.map((amt, i) => ({
      id: `ord_${i}`,
      receiptLabel: `Nota Kasir #${i + 1}`,
      targetAmount: amt,
    }));
    return {
      prompt: {
        skillKey: 'hitung',
        title: 'Simulasi Laci Kasir & Hitung Cepat',
        instructions: 'Susun pecahan uang pas pada baki untuk 3 nota transaksi!',
        tallyOrders,
      },
      secret: {
        skillKey: 'hitung',
        targetAmounts: amounts,
      },
    };
  }

  if (skillKey === 'teknis') {
    const angles = [90, 180, 270];
    const gearTargets = [
      { id: 'g1', label: 'Katup Uap Utama', initialAngle: angles[Math.floor(Math.random() * 3)], targetAngle: 0 },
      { id: 'g2', label: 'Roda Gigi Tenun', initialAngle: angles[Math.floor(Math.random() * 3)], targetAngle: 0 },
      { id: 'g3', label: 'Sekring Penggerak', initialAngle: angles[Math.floor(Math.random() * 3)], targetAngle: 0 },
      { id: 'g4', label: 'Sensor Kecepatan', initialAngle: angles[Math.floor(Math.random() * 3)], targetAngle: 0 },
    ];
    return {
      prompt: {
        skillKey: 'teknis',
        title: 'Kalibrasi Panel Roda Gigi Tekstil',
        instructions: 'Putar tiap komponen hingga takik indikator sejajar ke posisi 0° (Atas)!',
        gearTargets,
      },
      secret: {
        skillKey: 'teknis',
        targetAngles: gearTargets.map((g) => g.targetAngle),
      },
    };
  }

  // fisik
  const requiredReps = 6;
  return {
    prompt: {
      skillKey: 'fisik',
      title: 'Latihan Ritme Stamina & Kebugaran',
      instructions: 'Tekan tombol angkat tepat saat jarum masuk zona hijau sebanyak 6 repetisi!',
      requiredReps,
    },
    secret: {
      skillKey: 'fisik',
      requiredReps,
    },
  };
}

export function gradeCourseDrill(
  secret: Record<string, unknown>,
  submission: Record<string, unknown> | undefined
): { score: number; bonusSkill: number; multiplier: number } {
  if (!submission || Object.keys(submission).length === 0) {
    // Legacy backwards-compatible behavior: full base skillGain, 0 bonus
    return { score: 75, bonusSkill: 0, multiplier: 1 };
  }

  const skillKey = String(secret.skillKey || '');
  let score = 75;

  if (skillKey === 'komunikasi') {
    const expected = Array.isArray(secret.correctIds) ? (secret.correctIds as string[]) : [];
    const answers = Array.isArray(submission.dialogueAnswers) ? submission.dialogueAnswers.map(String) : [];
    if (expected.length > 0) {
      let ok = 0;
      for (let i = 0; i < expected.length; i++) {
        if (answers[i] === expected[i]) ok += 1;
      }
      score = Math.round((ok / expected.length) * 100);
    }
  } else if (skillKey === 'hitung') {
    const targets = Array.isArray(secret.targetAmounts) ? (secret.targetAmounts as number[]) : [];
    const totals = Array.isArray(submission.tallyTotals) ? submission.tallyTotals.map(Number) : [];
    if (targets.length > 0) {
      let pts = 0;
      for (let i = 0; i < targets.length; i++) {
        const diff = Math.abs((totals[i] || 0) - targets[i]);
        pts += diff === 0 ? 1 : diff <= 1000 ? 0.5 : 0;
      }
      score = Math.round((pts / targets.length) * 100);
    }
  } else if (skillKey === 'teknis') {
    const targets = Array.isArray(secret.targetAngles) ? (secret.targetAngles as number[]) : [];
    const angles = Array.isArray(submission.gearAngles) ? submission.gearAngles.map(Number) : [];
    if (targets.length > 0) {
      let ok = 0;
      for (let i = 0; i < targets.length; i++) {
        if (((angles[i] % 360) + 360) % 360 === targets[i]) ok += 1;
      }
      score = Math.round((ok / targets.length) * 100);
    }
  } else if (skillKey === 'fisik') {
    const req = Math.max(1, Number(secret.requiredReps || 6));
    const hits = Math.max(0, Math.min(req, Number(submission.repHits ?? 0)));
    score = Math.round((hits / req) * 100);
  }

  if (score >= 85) {
    return { score, bonusSkill: 2, multiplier: 1 };
  }
  if (score >= 50) {
    return { score, bonusSkill: 0, multiplier: 1 };
  }
  return { score, bonusSkill: 0, multiplier: 0.75 };
}

export function gradeWellnessSubmission(
  submission: Record<string, unknown> | undefined
): { extraPrimary: number; extraMood: number; score: number } {
  if (!submission || !submission.completed) {
    return { extraPrimary: 0, extraMood: 0, score: 0 };
  }
  const score = Math.max(0, Math.min(100, Number(submission.qualityScore ?? 0)));
  if (score >= 80) {
    return { extraPrimary: 10, extraMood: 5, score };
  }
  if (score >= 50) {
    return { extraPrimary: 5, extraMood: 3, score };
  }
  return { extraPrimary: 0, extraMood: 0, score };
}
