// src/phase1/backend/courseCatalog.ts
// UC #3: course catalog students search to add classes (course → section → Add class).
// CSULB doesn't offer a public Schedule of Classes API, so this is a seeded Fall 2026 catalog.
// Server.ts merges in any courses already saved in the cached_courses table (from OCR/.ics
// imports). To use real data, replace CATALOG with rows loaded from your own table.

export interface CatalogSection {
  section: string;
  classNumber: string;
  days: string[];
  startTime: string; // 24-hour "HH:MM"
  endTime: string;
  building: string;
  room: string;
  instructor: string;
}

export interface CatalogCourse {
  code: string; // "CECS 323"
  subject: string; // "CECS"
  title: string;
  units: number;
  sections: CatalogSection[];
}

const sec = (
  section: string,
  classNumber: string,
  days: string,
  startTime: string,
  endTime: string,
  building: string,
  room: string,
  instructor = 'Staff'
): CatalogSection => ({
  section,
  classNumber,
  days: days.split(','),
  startTime,
  endTime,
  building,
  room,
  instructor,
});

export const CATALOG: CatalogCourse[] = [
  { code: 'CECS 174', subject: 'CECS', title: 'Introduction to Programming and Problem Solving', units: 3, sections: [
    sec('01', '4101', 'Mon,Wed', '08:00', '09:15', 'ECS', '414'),
    sec('02', '4102', 'Tue,Thu', '11:00', '12:15', 'ECS', '416'),
  ] },
  { code: 'CECS 228', subject: 'CECS', title: 'Discrete Structures with Computing Applications', units: 3, sections: [
    sec('01', '4121', 'Mon,Wed', '11:00', '12:15', 'ECS', '308'),
    sec('02', '4122', 'Tue,Thu', '14:00', '15:15', 'VEC', '115'),
  ] },
  { code: 'CECS 274', subject: 'CECS', title: 'Data Structures', units: 3, sections: [
    sec('01', '4131', 'Mon,Wed', '09:30', '10:45', 'ECS', '302'),
    sec('02', '4132', 'Tue,Thu', '17:00', '18:15', 'ECS', '305'),
  ] },
  { code: 'CECS 323', subject: 'CECS', title: 'Database Fundamentals', units: 3, sections: [
    sec('01', '4151', 'Tue,Thu', '09:30', '10:45', 'ECS', '311'),
    sec('02', '4152', 'Mon,Wed', '14:00', '15:15', 'ECS', '311'),
  ] },
  { code: 'CECS 343', subject: 'CECS', title: 'Introduction to Software Engineering', units: 3, sections: [
    sec('01', '4161', 'Tue,Thu', '12:30', '13:45', 'ECS', '308'),
    sec('02', '4162', 'Mon,Wed', '17:00', '18:15', 'VEC', '330'),
  ] },
  { code: 'CECS 450', subject: 'CECS', title: 'Data Visualization', units: 3, sections: [
    sec('01', '4171', 'Tue,Thu', '12:30', '13:45', 'ECS', '412'),
  ] },
  { code: 'CECS 457', subject: 'CECS', title: 'Applied Machine Learning', units: 3, sections: [
    sec('01', '4181', 'Mon,Wed', '11:00', '12:15', 'VEC', '115'),
    sec('02', '4182', 'Mon,Wed', '13:00', '14:15', 'ECS', '412'),
  ] },
  { code: 'CECS 491A', subject: 'CECS', title: 'Computer Science Senior Project I', units: 3, sections: [
    sec('01', '4191', 'Mon,Wed', '09:00', '10:15', 'ECS', '302'),
    sec('02', '4192', 'Mon,Wed', '14:00', '15:15', 'ECS', '304'),
  ] },
  { code: 'CECS 491B', subject: 'CECS', title: 'Computer Science Senior Project II', units: 3, sections: [
    sec('01', '4193', 'Tue,Thu', '09:30', '10:45', 'ECS', '304'),
  ] },
  { code: 'MATH 122', subject: 'MATH', title: 'Calculus I', units: 4, sections: [
    sec('01', '5201', 'Mon,Tue,Wed,Thu', '08:00', '08:50', 'HSCI', '101'),
    sec('02', '5202', 'Mon,Tue,Wed,Thu', '12:00', '12:50', 'PH1', '200'),
  ] },
  { code: 'MATH 123', subject: 'MATH', title: 'Calculus II', units: 4, sections: [
    sec('01', '5211', 'Mon,Tue,Wed,Thu', '10:00', '10:50', 'PH1', '210'),
  ] },
  { code: 'MATH 247', subject: 'MATH', title: 'Introduction to Linear Algebra', units: 3, sections: [
    sec('01', '5221', 'Tue,Thu', '11:00', '12:15', 'PH1', '155'),
    sec('02', '5222', 'Mon,Wed', '15:30', '16:45', 'HSCI', '105'),
  ] },
  { code: 'MATH 380', subject: 'MATH', title: 'Probability and Statistics', units: 3, sections: [
    sec('01', '5231', 'Mon,Wed', '12:30', '13:45', 'PH1', '220'),
  ] },
  { code: 'PHYS 151', subject: 'PHYS', title: 'Mechanics and Heat', units: 4, sections: [
    sec('01', '5301', 'Mon,Wed', '10:00', '11:15', 'HSCI', '102'),
  ] },
  { code: 'ENGL 100', subject: 'ENGL', title: 'Composition I', units: 3, sections: [
    sec('01', '6101', 'Mon,Wed', '09:30', '10:45', 'PH1', '102'),
    sec('02', '6102', 'Tue,Thu', '15:30', '16:45', 'PH1', '104'),
  ] },
  { code: 'ENGL 317', subject: 'ENGL', title: 'Technical Writing', units: 3, sections: [
    sec('01', '6111', 'Tue,Thu', '14:00', '15:15', 'PH1', '120'),
  ] },
  { code: 'COMM 110', subject: 'COMM', title: 'Interpersonal Communication', units: 3, sections: [
    sec('01', '6201', 'Fri', '09:00', '11:45', 'PH1', '130'),
  ] },
  { code: 'HIST 172', subject: 'HIST', title: 'Early American History', units: 3, sections: [
    sec('01', '6301', 'Tue,Thu', '08:00', '09:15', 'PH1', '140'),
  ] },
  { code: 'POSC 100', subject: 'POSC', title: 'American Government', units: 3, sections: [
    sec('01', '6401', 'Mon,Wed', '15:30', '16:45', 'COB', '140'),
  ] },
  { code: 'ACCT 201', subject: 'ACCT', title: 'Elementary Financial Accounting', units: 3, sections: [
    sec('01', '7101', 'Tue,Thu', '09:30', '10:45', 'COB', '220'),
  ] },
];

/** Search by course code or title words, optionally within one subject. */
export function searchCatalog(
  catalog: CatalogCourse[],
  query: string,
  subject?: string
): CatalogCourse[] {
  const q = String(query ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const subj = String(subject ?? '').trim().toUpperCase();
  const compact = q.replace(/\s+/g, '');
  return catalog
    .filter((c) => !subj || c.subject === subj)
    .filter((c) => {
      if (!q) return true;
      const code = c.code.toLowerCase();
      if (code.includes(q) || code.replace(/\s+/g, '').includes(compact)) return true;
      const title = c.title.toLowerCase();
      return q.split(' ').every((word) => title.includes(word) || code.includes(word));
    })
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

/** Adds courses imported from OCR/.ics (cached_courses rows) that aren't already in the catalog. */
export function mergeCachedCourses(catalog: CatalogCourse[], rows: any[]): CatalogCourse[] {
  const known = new Set(catalog.map((c) => c.code.toUpperCase().replace(/\s+/g, ' ')));
  const extra: CatalogCourse[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const code = String(row?.course_code ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (!code || known.has(code)) continue;
    known.add(code);
    const days = Array.isArray(row.days) ? row.days.map(String) : String(row.days ?? '').split(',').map((d: string) => d.trim()).filter(Boolean);
    extra.push({
      code,
      subject: code.split(' ')[0],
      title: String(row.course_name ?? code),
      units: 3,
      sections: [
        sec('01', `IMP-${extra.length + 1}`, days.join(',') || 'Mon,Wed', String(row.start_time ?? '10:00'), String(row.end_time ?? '11:15'), String(row.building ?? 'TBA'), String(row.room ?? 'TBA')),
      ],
    });
  }
  return [...catalog, ...extra];
}