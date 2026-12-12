import {
  db, auth, collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, setDoc, onAuthStateChanged, signOut
} from "/assets/js/firebase-config.js";
import { escapeHtml, GRADE_LABELS } from "/assets/js/main.js";

window.addEventListener("unhandledrejection", (ev) => {
  alert("حصل خطأ: " + ((ev.reason && ev.reason.message) || ev.reason));
});
window.addEventListener("error", (ev) => {
  alert("خطأ في الصفحة: " + ev.message);
});

/* ============== أرقام أولياء الأمور (خاصة بالمعلم فقط) ============== */
function waLink(phone, text) {
  let p = String(phone || "").replace(/\D/g, "");
  if (!p) return "";
  if (p.startsWith("00")) p = p.slice(2);
  else if (p.startsWith("0")) p = "20" + p.slice(1);
  else if (p.length === 10 && p.startsWith("1")) p = "20" + p;
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

let parentPhonesPromise = null;
function getParentPhones(force = false) {
  if (!parentPhonesPromise || force) {
    parentPhonesPromise = getDocs(collection(db, "parentContacts"))
      .then(snap => {
        const m = {};
        snap.forEach(d => { m[d.id] = d.data().phone || ""; });
        return m;
      })
      .catch(() => ({}));
  }
  return parentPhonesPromise;
}

function parentBtns(sid, phone, text) {
  if (!phone) {
    return `<button class="btn btn-outline btn-sm" data-setphone="${sid}">➕ رقم ولي الأمر</button>`;
  }
  return `<a class="btn btn-gold btn-sm" target="_blank" rel="noopener" href="${waLink(phone, text)}">📱 ولي الأمر</a>
    <button class="btn btn-outline btn-sm" data-setphone="${sid}" title="تعديل الرقم">✏️</button>`;
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-setphone]");
  if (!b) return;
  const v = prompt("اكتب رقم واتساب ولي الأمر (مثال: 01012345678):");
  if (!v || !v.trim()) return;
  await setDoc(doc(db, "parentContacts", b.dataset.setphone), { phone: v.trim() });
  await getParentPhones(true);
  loadAbsenceAlerts();
  loadPaymentRoster();
});

/* ============== حراسة الدخول: لازم يكون المعلم مسجّل دخول ============== */
onAuthStateChanged(auth, (user) => {
  if (!user) location.href = "/admin/login.html";
});
document.getElementById("logoutBtn").addEventListener("click", () => signOut(auth));

/* ============== التبويبات ============== */
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".tab-panel").forEach(p => { p.classList.add("hidden"); p.classList.remove("flex"); });
    const panel = document.getElementById("tab-" + btn.dataset.tab);
    panel.classList.remove("hidden");
    panel.classList.add("flex");
  });
});

/* =====================================================================
   الدروس
   ===================================================================== */
const lessonForm = document.getElementById("lessonForm");
const lessonsAdminList = document.getElementById("lessonsAdminList");

async function loadLessonsAdmin() {
  lessonsAdminList.innerHTML = `<div class="item-card skeleton h-14"></div>`;
  const snap = await getDocs(collection(db, "lessons"));
  if (snap.empty) { lessonsAdminList.innerHTML = `<p class="text-sm opacity-60">لا توجد دروس بعد.</p>`; return; }
  lessonsAdminList.innerHTML = "";
  snap.forEach(docu => {
    const d = docu.data();
    lessonsAdminList.insertAdjacentHTML("beforeend", `
      <div class="item-card">
        <div class="flex-1">
          <div class="font-bold">${escapeHtml(d.title)}</div>
          <div class="text-xs opacity-60">${GRADE_LABELS[d.grade] || d.grade} · ${d.type}</div>
        </div>
        <button class="btn btn-outline btn-sm" data-edit="${docu.id}">تعديل</button>
        <button class="btn btn-danger btn-sm" data-del="${docu.id}">حذف</button>
      </div>`);
  });
  lessonsAdminList.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editLesson(b.dataset.edit)));
  lessonsAdminList.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => delLesson(b.dataset.del)));
}

async function editLesson(id) {
  const snap = await getDoc(doc(db, "lessons", id));
  if (!snap.exists()) return;
  const d = snap.data();
  document.getElementById("lesson_id").value = id;
  document.getElementById("lesson_title").value = d.title || "";
  document.getElementById("lesson_grade").value = d.grade || "1";
  document.getElementById("lesson_type").value = d.type || "text";
  document.getElementById("lesson_content").value = d.content || "";
  document.getElementById("lesson_order").value = d.order || 1;
  document.getElementById("lessonCancelEdit").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function delLesson(id) {
  if (!confirm("هل تريد حذف هذا الدرس نهائياً؟")) return;
  await deleteDoc(doc(db, "lessons", id));
  loadLessonsAdmin();
}

document.getElementById("lessonCancelEdit").addEventListener("click", () => {
  lessonForm.reset();
  document.getElementById("lesson_id").value = "";
  document.getElementById("lessonCancelEdit").classList.add("hidden");
});

lessonForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("lesson_id").value;
  const payload = {
    title: document.getElementById("lesson_title").value.trim(),
    grade: document.getElementById("lesson_grade").value,
    type: document.getElementById("lesson_type").value,
        branch: (document.getElementById("lesson_branch") || {}).value || "",
    pdfUrl: ((document.getElementById("lesson_pdf") || {}).value || "").trim(),
    examId: (document.getElementById("lesson_exam") || {}).value || "",
    content: document.getElementById("lesson_content").value.trim(),
    order: Number(document.getElementById("lesson_order").value) || 1,
    updatedAt: Date.now()
  };
  if (id) {
    await updateDoc(doc(db, "lessons", id), payload);
  } else {
    payload.createdAt = Date.now();
    await addDoc(collection(db, "lessons"), payload);
  }
  lessonForm.reset();
  document.getElementById("lesson_id").value = "";
  document.getElementById("lessonCancelEdit").classList.add("hidden");
  loadLessonsAdmin();
});

/* =====================================================================
   الامتحانات
   ===================================================================== */
const examForm = document.getElementById("examForm");
const examsAdminList = document.getElementById("examsAdminList");
const questionsBuilder = document.getElementById("questionsBuilder");
let qCounter = 0;

function addQuestionRow(qData = null) {
  const idx = qCounter++;
  const type = qData?.type || "mcq";
  const wrap = document.createElement("div");
  wrap.className = "p-4 rounded-xl";
  wrap.style.background = "var(--paper-2)";
  wrap.dataset.qid = idx;
  wrap.innerHTML = `
    <div class="flex justify-between items-center mb-2">
      <span class="font-bold text-sm">سؤال</span>
      <button type="button" class="btn btn-danger btn-sm" data-remove-q>حذف السؤال</button>
    </div>
        <input class="field mb-2 q-text" placeholder="نص السؤال" value="${qData ? escapeHtml(qData.text) : ""}">
    <input class="field mb-2 q-topic" placeholder="التصنيف (اختياري): إعراب، جمع، بلاغة..." value="${qData && qData.topic ? escapeHtml(qData.topic) : ""}">
    <select class="field mb-2 q-type">
      <option value="mcq" ${type === "mcq" ? "selected" : ""}>اختيار من متعدد</option>
      <option value="tf" ${type === "tf" ? "selected" : ""}>صح / خطأ</option>
    </select>
    <div class="q-options-wrap"></div>
  `;
  questionsBuilder.appendChild(wrap);

  const optWrap = wrap.querySelector(".q-options-wrap");
  function renderOptions() {
    const t = wrap.querySelector(".q-type").value;
    if (t === "tf") {
      const correct = qData?.type === "tf" ? qData.correctIndex : 0;
      optWrap.innerHTML = `
        <div class="text-xs opacity-60 mb-1">اختر الإجابة الصحيحة</div>
        <label class="flex items-center gap-2 mb-1"><input type="radio" name="tfcorrect${idx}" value="0" ${correct === 0 ? "checked" : ""}> صح</label>
        <label class="flex items-center gap-2"><input type="radio" name="tfcorrect${idx}" value="1" ${correct === 1 ? "checked" : ""}> خطأ</label>`;
    } else {
      const opts = qData?.type === "mcq" ? qData.options : ["", "", "", ""];
      const correct = qData?.type === "mcq" ? qData.correctIndex : 0;
      optWrap.innerHTML = `
        <div class="text-xs opacity-60 mb-1">اكتب الاختيارات وحدد الإجابة الصحيحة</div>
        ${opts.map((o, oi) => `
          <div class="flex items-center gap-2 mb-1">
            <input type="radio" name="mcqcorrect${idx}" value="${oi}" ${correct === oi ? "checked" : ""}>
            <input class="field q-option" data-oi="${oi}" placeholder="اختيار ${oi + 1}" value="${escapeHtml(o || "")}">
          </div>`).join("")}`;
    }
  }
  renderOptions();
  wrap.querySelector(".q-type").addEventListener("change", renderOptions);
  wrap.querySelector("[data-remove-q]").addEventListener("click", () => wrap.remove());
}

document.getElementById("addQuestionBtn").addEventListener("click", () => addQuestionRow());

document.getElementById("importQuestionsBtn").addEventListener("click", () => {
  const raw = document.getElementById("bulk_import_text").value;
  const blocks = raw.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  let imported = 0;
  blocks.forEach(block => {
    const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
        let topic = "";
    if (lines[0] && lines[0].startsWith("#")) topic = lines.shift().slice(1).trim();
    if (lines.length < 3) return;
    const questionText = lines[0];
    const options = [];
    let correctIndex = 0;
    lines.slice(1).forEach((line, i) => {
      if (line.startsWith("*")) {
        correctIndex = i;
        options.push(line.slice(1).trim());
      } else {
        options.push(line);
      }
    });
        addQuestionRow({ text: questionText, type: "mcq", options, correctIndex, topic });
    imported++;
  });
  if (imported > 0) {
    document.getElementById("bulk_import_text").value = "";
    alert(`تم استيراد ${imported} سؤال بنجاح ✔ راجعهم تحت قبل الحفظ.`);
  } else {
    alert("لم يتم التعرف على أي أسئلة، تأكد من التنسيق (سؤال + اختيارات، وسطر فاضي بين كل سؤال والتاني)");
  }
});

function collectQuestions() {
  const questions = [];
  questionsBuilder.querySelectorAll("[data-qid]").forEach(wrap => {
    const text = wrap.querySelector(".q-text").value.trim();
    const type = wrap.querySelector(".q-type").value;
    if (type === "tf") {
      const checked = wrap.querySelector(`input[name^="tfcorrect"]:checked`);
      questions.push({ text, type: "tf", correctIndex: checked ? Number(checked.value) : 0 });
    } else {
      const options = [...wrap.querySelectorAll(".q-option")].map(i => i.value.trim());
      const checked = wrap.querySelector(`input[name^="mcqcorrect"]:checked`);
      questions.push({ text, type: "mcq", options, correctIndex: checked ? Number(checked.value) : 0 });
    }
  });
    const wraps = [...questionsBuilder.querySelectorAll("[data-qid]")];
  questions.forEach((q, i) => { q.topic = wraps[i].querySelector(".q-topic").value.trim(); });
  return questions;
}

async function loadExamsAdmin() {
  examsAdminList.innerHTML = `<div class="item-card skeleton h-14"></div>`;
  const snap = await getDocs(collection(db, "exams"));
  if (snap.empty) { examsAdminList.innerHTML = `<p class="text-sm opacity-60">لا توجد امتحانات بعد.</p>`; return; }
  examsAdminList.innerHTML = "";
  snap.forEach(docu => {
    const d = docu.data();
    examsAdminList.insertAdjacentHTML("beforeend", `
      <div class="item-card">
        <div class="flex-1">
          <div class="font-bold">${escapeHtml(d.title)}</div>
          <div class="text-xs opacity-60">${GRADE_LABELS[d.grade] || d.grade} · ${(d.questions || []).length} سؤال</div>
        </div>
        <button class="btn btn-outline btn-sm" data-edit="${docu.id}">تعديل</button>
        <button class="btn btn-danger btn-sm" data-del="${docu.id}">حذف</button>
      </div>`);
  });
  examsAdminList.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editExam(b.dataset.edit)));
  examsAdminList.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => delExam(b.dataset.del)));
}

async function editExam(id) {
  const snap = await getDoc(doc(db, "exams", id));
  if (!snap.exists()) return;
  const d = snap.data();
  document.getElementById("exam_id").value = id;
  document.getElementById("exam_title").value = d.title || "";
  document.getElementById("exam_grade").value = d.grade || "1";
  document.getElementById("exam_duration").value = d.duration || "";
  questionsBuilder.innerHTML = "";
  (d.questions || []).forEach(q => addQuestionRow(q));
  document.getElementById("examCancelEdit").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function delExam(id) {
  if (!confirm("هل تريد حذف هذا الامتحان نهائياً؟")) return;
  await deleteDoc(doc(db, "exams", id));
  loadExamsAdmin();
}

document.getElementById("examCancelEdit").addEventListener("click", () => {
  examForm.reset();
  document.getElementById("exam_id").value = "";
  document.getElementById("exam_duration").value = "";
  questionsBuilder.innerHTML = "";
  document.getElementById("examCancelEdit").classList.add("hidden");
});

examForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("exam_id").value;
  const payload = {
    title: document.getElementById("exam_title").value.trim(),
    grade: document.getElementById("exam_grade").value,
    duration: Number(document.getElementById("exam_duration").value) || null,
    questions: collectQuestions(),
    updatedAt: Date.now()
  };
  if (id) {
    await updateDoc(doc(db, "exams", id), payload);
  } else {
    payload.createdAt = Date.now();
    await addDoc(collection(db, "exams"), payload);
  }
  examForm.reset();
  document.getElementById("exam_id").value = "";
  questionsBuilder.innerHTML = "";
  document.getElementById("examCancelEdit").classList.add("hidden");
  loadExamsAdmin();
});
/* =====================================================================
   الواجبات
   ===================================================================== */
const homeworkForm = document.getElementById("homeworkForm");
const homeworkAdminList = document.getElementById("homeworkAdminList");
let currentHwSubmissionId = null;

async function loadHomeworkAdmin() {
  homeworkAdminList.innerHTML = `<div class="item-card skeleton h-14"></div>`;
  const snap = await getDocs(collection(db, "homework"));
  if (snap.empty) { homeworkAdminList.innerHTML = `<p class="text-sm opacity-60">لا توجد واجبات بعد.</p>`; return; }
  homeworkAdminList.innerHTML = "";
  snap.forEach(docu => {
    const d = docu.data();
    homeworkAdminList.insertAdjacentHTML("beforeend", `
      <div class="item-card">
        <div class="flex-1">
          <div class="font-bold">${escapeHtml(d.title)}</div>
          <div class="text-xs opacity-60">${GRADE_LABELS[d.grade] || d.grade} · تم التسليم: ${(d.submittedStudentIds || []).length}</div>
        </div>
        <button class="btn btn-outline btn-sm" data-track="${docu.id}">تسجيل التسليم</button>
        <button class="btn btn-outline btn-sm" data-edit="${docu.id}">تعديل</button>
        <button class="btn btn-danger btn-sm" data-del="${docu.id}">حذف</button>
      </div>`);
  });
  homeworkAdminList.querySelectorAll("[data-track]").forEach(b => b.addEventListener("click", () => openHwSubmissionPanel(b.dataset.track)));
  homeworkAdminList.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editHomework(b.dataset.edit)));
  homeworkAdminList.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => delHomework(b.dataset.del)));
}

async function editHomework(id) {
  const snap = await getDoc(doc(db, "homework", id));
  if (!snap.exists()) return;
  const d = snap.data();
  document.getElementById("hw_id").value = id;
  document.getElementById("hw_title").value = d.title || "";
  document.getElementById("hw_grade").value = d.grade || "1";
  document.getElementById("hw_due").value = d.dueDate || "";
  document.getElementById("hw_content").value = d.content || "";
  document.getElementById("hwCancelEdit").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function delHomework(id) {
  if (!confirm("هل تريد حذف هذا الواجب نهائياً؟")) return;
  await deleteDoc(doc(db, "homework", id));
  loadHomeworkAdmin();
}

document.getElementById("hwCancelEdit").addEventListener("click", () => {
  homeworkForm.reset();
  document.getElementById("hw_id").value = "";
  document.getElementById("hwCancelEdit").classList.add("hidden");
});

homeworkForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("hw_id").value;
  const payload = {
    title: document.getElementById("hw_title").value.trim(),
    grade: document.getElementById("hw_grade").value,
    dueDate: document.getElementById("hw_due").value || null,
    content: document.getElementById("hw_content").value.trim(),
    updatedAt: Date.now()
  };
  if (id) {
    await updateDoc(doc(db, "homework", id), payload);
  } else {
    payload.createdAt = Date.now();
    payload.submittedStudentIds = [];
    await addDoc(collection(db, "homework"), payload);
  }
  homeworkForm.reset();
  document.getElementById("hw_id").value = "";
  document.getElementById("hwCancelEdit").classList.add("hidden");
  loadHomeworkAdmin();
});

async function openHwSubmissionPanel(id) {
  currentHwSubmissionId = id;
  const snap = await getDoc(doc(db, "homework", id));
  if (!snap.exists()) return;
  const d = snap.data();
  document.getElementById("hwSubmissionTitle").textContent = `${d.title} — ${GRADE_LABELS[d.grade] || d.grade}`;
  document.getElementById("hwSubmissionPanel").classList.remove("hidden");
  const listEl = document.getElementById("homeworkStudentList");
  listEl.innerHTML = `<div class="item-card skeleton h-12"></div>`;
  const studentsSnap = await getDocs(query(collection(db, "students"), where("grade", "==", d.grade)));
  if (studentsSnap.empty) {
    listEl.innerHTML = `<p class="text-sm opacity-60">لا يوجد طلاب في هذه المرحلة.</p>`;
    return;
  }
  const submittedIds = d.submittedStudentIds || [];
  listEl.innerHTML = "";
  studentsSnap.forEach(docu => {
    const sd = docu.data();
    const checked = submittedIds.includes(docu.id) ? "checked" : "";
    listEl.insertAdjacentHTML("beforeend", `
      <label class="option-row">
        <input type="checkbox" class="hw-check" value="${docu.id}" ${checked}>
        <span>${escapeHtml(sd.name)}</span>
        <span class="text-xs opacity-50">(علّم عند التسليم)</span>
      </label>`);
  });
  document.getElementById("hwSubmissionPanel").scrollIntoView({ behavior: "smooth" });
}

document.getElementById("closeHwSubmissionPanel").addEventListener("click", () => {
  document.getElementById("hwSubmissionPanel").classList.add("hidden");
  currentHwSubmissionId = null;
});

document.getElementById("saveHomeworkSubmissionBtn").addEventListener("click", async () => {
  if (!currentHwSubmissionId) return;
  const submittedIds = [...document.querySelectorAll(".hw-check:checked")].map(c => c.value);
  await updateDoc(doc(db, "homework", currentHwSubmissionId), { submittedStudentIds: submittedIds });
  document.getElementById("homeworkSavedMsg").classList.remove("hidden");
  setTimeout(() => document.getElementById("homeworkSavedMsg").classList.add("hidden"), 2500);
  loadHomeworkAdmin();
});
/* =====================================================================
   الطلاب
   ===================================================================== */
const studentForm = document.getElementById("studentForm");
const studentsAdminList = document.getElementById("studentsAdminList");

async function loadStudentsAdmin() {
  studentsAdminList.innerHTML = `<div class="item-card skeleton h-14"></div>`;
  const snap = await getDocs(collection(db, "students"));
  if (snap.empty) { studentsAdminList.innerHTML = `<p class="text-sm opacity-60">لا يوجد طلاب مسجلون بعد.</p>`; return; }
  const byGrade = {};
  snap.forEach(docu => {
    const d = docu.data();
    if (!byGrade[d.grade]) byGrade[d.grade] = [];
    byGrade[d.grade].push({ id: docu.id, ...d });
  });
    const known = ["1", "2", "3", "sec1", "sec2", "grammar"];
  const gradeOrder = [...known, ...Object.keys(byGrade).filter(g => !known.includes(g))];
  studentsAdminList.innerHTML = "";
  gradeOrder.forEach(g => {
    if (!byGrade[g] || byGrade[g].length === 0) return;
    byGrade[g].sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar"));
    studentsAdminList.insertAdjacentHTML("beforeend", `
      <div class="font-bold mt-3 mb-1" style="color:var(--gold)">— ${GRADE_LABELS[g] || g} (${byGrade[g].length}) —</div>`);
    byGrade[g].forEach(d => {
      studentsAdminList.insertAdjacentHTML("beforeend", `
        <div class="item-card">
          <div class="flex-1">
            <div class="font-bold">${escapeHtml(d.name)}</div>
            <div class="text-xs opacity-60">الكود: <span class="font-bold" style="color:var(--gold)">${escapeHtml(String(d.code || "—"))}</span></div>
          </div>
          <button class="btn btn-danger btn-sm" data-del="${d.id}">حذف</button>
        </div>`);
    });
  });
  studentsAdminList.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("حذف هذا الطالب؟")) return;
    await deleteDoc(doc(db, "students", b.dataset.del));
    loadStudentsAdmin();
  }));
}

studentForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = String(Math.floor(1000 + Math.random() * 9000));
    const newStudentRef = await addDoc(collection(db, "students"), {
    name: document.getElementById("student_name").value.trim(),
    grade: document.getElementById("student_grade").value,
    code,
    createdAt: Date.now()
  });
    const parentPhone = document.getElementById("student_parent_phone").value.trim();
  if (parentPhone) await setDoc(doc(db, "parentContacts", newStudentRef.id), { phone: parentPhone });
  studentForm.reset();
  loadStudentsAdmin();
  alert(`تم إضافة الطالب بنجاح. الكود السري الخاص به: ${code}\nاكتبه وسلّمه للطالب.`);
});

/* =====================================================================
   الحضور والغياب
   ===================================================================== */
const attGradeSel = document.getElementById("att_grade");
const attDateInput = document.getElementById("att_date");
const attendanceStudentList = document.getElementById("attendanceStudentList");
attDateInput.value = new Date().toISOString().slice(0, 10);

async function loadAttendanceRoster() {
  attendanceStudentList.innerHTML = `<div class="item-card skeleton h-12"></div>`;
  const q = query(collection(db, "students"), where("grade", "==", attGradeSel.value));
  const snap = await getDocs(q);
  if (snap.empty) {
    attendanceStudentList.innerHTML = `<p class="text-sm opacity-60">لا يوجد طلاب في هذه المرحلة، أضفهم من تبويب الطلاب.</p>`;
    return;
  }
  attendanceStudentList.innerHTML = "";
  snap.forEach(docu => {
    const d = docu.data();
    attendanceStudentList.insertAdjacentHTML("beforeend", `
      <label class="option-row">
        <input type="checkbox" class="att-check" value="${docu.id}">
        <span>${escapeHtml(d.name)}</span>
        <span class="text-xs opacity-50">(علّم عند الغياب)</span>
      </label>`);
  });
}

attGradeSel.addEventListener("change", loadAttendanceRoster);

document.getElementById("saveAttendanceBtn").addEventListener("click", async () => {
  const absentIds = [...document.querySelectorAll(".att-check:checked")].map(c => c.value);
  const key = `${attGradeSel.value}_${attDateInput.value}`;
  await setDoc(doc(db, "attendance", key), {
    grade: attGradeSel.value,
    date: attDateInput.value,
    absentStudentIds: absentIds,
    updatedAt: Date.now()
  });
  document.getElementById("attendanceSavedMsg").classList.remove("hidden");
  setTimeout(() => document.getElementById("attendanceSavedMsg").classList.add("hidden"), 2500);
  loadAttendanceHistory();
  loadAbsenceAlerts();
});
async function loadAttendanceHistory() {
  const box = document.getElementById("attendanceHistory");
  box.innerHTML = `<div class="item-card skeleton h-12"></div>`;
  const snap = await getDocs(collection(db, "attendance"));
  if (snap.empty) { box.innerHTML = `<p class="text-sm opacity-60">لا يوجد سجل غياب بعد.</p>`; return; }
  const rows = [];
  snap.forEach(docu => rows.push(docu.data()));
  rows.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  box.innerHTML = "";
  rows.slice(0, 20).forEach(d => {
    box.insertAdjacentHTML("beforeend", `
      <div class="item-card">
        <div class="flex-1">
          <div class="font-bold">${d.date} — ${GRADE_LABELS[d.grade] || d.grade}</div>
          <div class="text-xs opacity-60">عدد الغائبين: ${(d.absentStudentIds || []).length}</div>
        </div>
      </div>`);
  });
}

/* =====================================================================
   نتائج الطلاب
   ===================================================================== */
const resultsGradeFilter = document.getElementById("results_grade_filter");
const resultsAdminList = document.getElementById("resultsAdminList");

async function loadAllResultsAdmin() {
  resultsAdminList.innerHTML = `<div class="item-card skeleton h-14"></div>`;
  const snap = await getDocs(collection(db, "examResults"));
  if (snap.empty) { resultsAdminList.innerHTML = `<p class="text-sm opacity-60">لا توجد نتائج بعد.</p>`; return; }
  let rows = [];
  snap.forEach(docu => rows.push({ id: docu.id, ...docu.data() }));
  if (resultsGradeFilter.value) {
    rows = rows.filter(r => r.grade === resultsGradeFilter.value);
  }
  if (rows.length === 0) { resultsAdminList.innerHTML = `<p class="text-sm opacity-60">لا توجد نتائج لهذه المرحلة.</p>`; return; }

  const byExam = {};
  rows.forEach(r => {
    const key = r.examId || r.examTitle || "بدون اسم";
    if (!byExam[key]) byExam[key] = { title: r.examTitle || "امتحان", grade: r.grade, items: [] };
    byExam[key].items.push(r);
  });

  const examGroups = Object.values(byExam).sort((a, b) => {
    const aLatest = Math.max(...a.items.map(i => i.createdAt || 0));
    const bLatest = Math.max(...b.items.map(i => i.createdAt || 0));
    return bLatest - aLatest;
  });

  resultsAdminList.innerHTML = "";
  examGroups.forEach(group => {
    group.items.sort((a, b) => (b.score / (b.total || 1)) - (a.score / (a.total || 1)));
    resultsAdminList.insertAdjacentHTML("beforeend", `
      <div class="font-bold mt-3 mb-1" style="color:var(--gold)">📝 ${escapeHtml(group.title)} — ${GRADE_LABELS[group.grade] || group.grade} (${group.items.length} طالب)</div>`);
    group.items.forEach(r => {
      const pct = r.total ? Math.round((r.score / r.total) * 100) : 0;
      const date = r.createdAt ? new Date(r.createdAt).toLocaleString("ar-EG") : "";
      const hasDetail = Array.isArray(r.answersDetail) && r.answersDetail.length > 0;
      resultsAdminList.insertAdjacentHTML("beforeend", `
        <div class="item-card flex-col items-stretch">
          <div class="flex items-center gap-3">
            <div class="flex-1">
              <div class="font-bold">${escapeHtml(r.studentName || "طالب")}</div>
              <div class="text-xs opacity-60">${date}</div>
            </div>
            <span class="badge badge-exam">${r.score} / ${r.total} (${pct}%)</span>
            ${hasDetail ? `<button class="btn btn-outline btn-sm" data-detail="${r.id}">التفاصيل</button>` : ""}
          </div>
          <div id="detail-${r.id}" class="hidden mt-3 pt-3" style="border-top:1px dashed var(--line)"></div>
        </div>`);
    });
  });

  resultsAdminList.querySelectorAll("[data-detail]").forEach(b => {
    b.addEventListener("click", () => {
      const panel = document.getElementById(`detail-${b.dataset.detail}`);
      if (!panel.classList.contains("hidden")) { panel.classList.add("hidden"); return; }
      if (!panel.dataset.rendered) {
        const r = rows.find(x => x.id === b.dataset.detail);
        panel.innerHTML = (r.answersDetail || []).map((a, i) => `
          <div class="text-sm mb-2 p-2 rounded-lg" style="background:${a.isCorrect ? '#eaf5ec' : '#fbeae7'}">
            <div class="font-bold">${i + 1}. ${escapeHtml(a.question)}</div>
            <div>إجابة الطالب: ${escapeHtml(a.chosenText || "لم يجب")}</div>
            ${!a.isCorrect ? `<div style="color:var(--success)">الصحيح: ${escapeHtml(a.correctText)}</div>` : ""}
          </div>`).join("");
        panel.dataset.rendered = "1";
      }
      panel.classList.remove("hidden");
    });
  });
}

resultsGradeFilter.addEventListener("change", loadAllResultsAdmin);

/* =====================================================================
   تنبيهات الغياب المتكرر
   ===================================================================== */
const absenceThresholdSel = document.getElementById("absence_threshold");
const absenceAlertsList = document.getElementById("absenceAlertsList");

async function loadAbsenceAlerts() {
  absenceAlertsList.innerHTML = `<div class="item-card skeleton h-12"></div>`;
  const [attSnap, studentsSnap] = await Promise.all([
    getDocs(collection(db, "attendance")),
    getDocs(collection(db, "students"))
  ]);

  const studentsMap = {};
  studentsSnap.forEach(docu => { studentsMap[docu.id] = docu.data(); });

  const counts = {};
  attSnap.forEach(docu => {
    const d = docu.data();
    (d.absentStudentIds || []).forEach(sid => {
      counts[sid] = (counts[sid] || 0) + 1;
    });
  });

    const phones = await getParentPhones();
  const threshold = Number(absenceThresholdSel.value);
  const rows = Object.entries(counts)
    .filter(([sid, count]) => count >= threshold && studentsMap[sid])
    .map(([sid, count]) => ({ sid, count, ...studentsMap[sid] }))
    .sort((a, b) => b.count - a.count);

  if (rows.length === 0) {
    absenceAlertsList.innerHTML = `<p class="text-sm opacity-60">لا يوجد طلاب تخطوا هذا الحد من الغياب حالياً.</p>`;
    return;
  }

  absenceAlertsList.innerHTML = "";
  rows.forEach(r => {
    absenceAlertsList.insertAdjacentHTML("beforeend", `
      <div class="item-card">
        <span class="text-2xl">⚠️</span>
        <div class="flex-1">
          <div class="font-bold">${escapeHtml(r.name)}</div>
          <div class="text-xs opacity-60">${GRADE_LABELS[r.grade] || r.grade}</div>
        </div>
                <span class="badge" style="background:#fbeae7;color:var(--danger)">${r.count} غياب</span>
        ${parentBtns(r.sid, phones[r.sid], `السلام عليكم، ولي أمر الطالب ${r.name}. نود إبلاغكم أن عدد مرات غياب الطالب عن حصص اللغة العربية بلغ ${r.count} مرات، برجاء المتابعة. أ/ أحمد أبوالحسن`)}
      </div>`);
  });
}

absenceThresholdSel.addEventListener("change", loadAbsenceAlerts);

/* =====================================================================
   المصروفات
   ===================================================================== */
const payGradeSel = document.getElementById("pay_grade");
const payMonthInput = document.getElementById("pay_month");
const paymentStudentList = document.getElementById("paymentStudentList");
payMonthInput.value = new Date().toISOString().slice(0, 7);

async function loadPaymentRoster() {
  paymentStudentList.innerHTML = `<div class="item-card skeleton h-12"></div>`;
  const key = `${payGradeSel.value}_${payMonthInput.value}`;
  const [studentsSnap, paySnap] = await Promise.all([
    getDocs(query(collection(db, "students"), where("grade", "==", payGradeSel.value))),
    getDoc(doc(db, "payments", key))
  ]);
  if (studentsSnap.empty) {
    paymentStudentList.innerHTML = `<p class="text-sm opacity-60">لا يوجد طلاب في هذه المرحلة، أضفهم من تبويب الطلاب.</p>`;
    return;
  }
  const paidIds = paySnap.exists() ? (paySnap.data().paidStudentIds || []) : [];
  paymentStudentList.innerHTML = "";
    const unpaidBox = document.getElementById("unpaidAlertsList");
  const phones = await getParentPhones();
  const unpaidRows = [];
  studentsSnap.forEach(docu => {
    const d = docu.data();
    const checked = paidIds.includes(docu.id) ? "checked" : "";
    paymentStudentList.insertAdjacentHTML("beforeend", `
      <label class="option-row">
        <input type="checkbox" class="pay-check" value="${docu.id}" ${checked}>
        <span>${escapeHtml(d.name)}</span>
        <span class="text-xs opacity-50">(علّم عند الدفع)</span>
      </label>`);
        if (!paidIds.includes(docu.id)) unpaidRows.push({ ...d, id: docu.id });
  });
  if (unpaidRows.length === 0) {
    unpaidBox.innerHTML = `<p class="text-sm opacity-60">كل الطلاب دفعوا هذا الشهر 🎉</p>`;
  } else {
    unpaidBox.innerHTML = "";
    unpaidRows.forEach(d => {
      unpaidBox.insertAdjacentHTML("beforeend", `
        <div class="item-card">
          <span class="text-2xl">⚠️</span>
          <div class="flex-1">
            <div class="font-bold">${escapeHtml(d.name)}</div>
          </div>
                    <span class="badge" style="background:#fbeae7;color:var(--danger)">لم يدفع</span>
          ${parentBtns(d.id, phones[d.id], `السلام عليكم، ولي أمر الطالب ${d.name}. تذكير ودي بأن مصروفات شهر ${payMonthInput.value} لم يتم تسجيلها بعد، نشكر لكم تعاونكم. أ/ أحمد أبوالحسن`)}
        </div>`);
    });
  }
}
payGradeSel.addEventListener("change", loadPaymentRoster);
payMonthInput.addEventListener("change", loadPaymentRoster);

document.getElementById("savePaymentBtn").addEventListener("click", async () => {
  const paidIds = [...document.querySelectorAll(".pay-check:checked")].map(c => c.value);
  const key = `${payGradeSel.value}_${payMonthInput.value}`;
  await setDoc(doc(db, "payments", key), {
    grade: payGradeSel.value,
    month: payMonthInput.value,
    paidStudentIds: paidIds,
    updatedAt: Date.now()
  });
  document.getElementById("paymentSavedMsg").classList.remove("hidden");
  setTimeout(() => document.getElementById("paymentSavedMsg").classList.add("hidden"), 2500);
  loadPaymentHistory();
});

async function loadPaymentHistory() {
  const box = document.getElementById("paymentHistory");
  box.innerHTML = `<div class="item-card skeleton h-12"></div>`;
  const snap = await getDocs(collection(db, "payments"));
  if (snap.empty) { box.innerHTML = `<p class="text-sm opacity-60">لا يوجد سجل مصروفات بعد.</p>`; return; }
  const rows = [];
  snap.forEach(docu => rows.push(docu.data()));
  rows.sort((a, b) => (b.month || "").localeCompare(a.month || ""));
  box.innerHTML = "";
  rows.slice(0, 20).forEach(d => {
    box.insertAdjacentHTML("beforeend", `
      <div class="item-card">
        <div class="flex-1">
          <div class="font-bold">${d.month} — ${GRADE_LABELS[d.grade] || d.grade}</div>
          <div class="text-xs opacity-60">عدد الدافعين: ${(d.paidStudentIds || []).length}</div>
        </div>
      </div>`);
  });
}

/* ============== تشغيل أولي ============== */
loadLessonsAdmin();
loadExamsAdmin();
loadStudentsAdmin();
loadAttendanceRoster();
loadAttendanceHistory();
loadAllResultsAdmin();
loadAbsenceAlerts();
/* =====================================================================
   التحدي اليومي/الأسبوعي
   ===================================================================== */
const challengeForm = document.getElementById("challengeForm");
const challengeAdminList = document.getElementById("challengeAdminList");
let currentChCompletionId = null;

async function loadChallengeAdmin() {
  challengeAdminList.innerHTML = `<div class="item-card skeleton h-14"></div>`;
  const snap = await getDocs(collection(db, "challenges"));
  if (snap.empty) { challengeAdminList.innerHTML = `<p class="text-sm opacity-60">لا توجد تحديات بعد.</p>`; return; }
  challengeAdminList.innerHTML = "";
  snap.forEach(docu => {
    const d = docu.data();
    challengeAdminList.insertAdjacentHTML("beforeend", `
      <div class="item-card">
        <div class="flex-1">
          <div class="font-bold">${escapeHtml(d.title)}</div>
          <div class="text-xs opacity-60">${GRADE_LABELS[d.grade] || d.grade} · ${d.xpReward || 0} نقطة · أنجزه: ${(d.completedStudentIds || []).length}</div>
        </div>
        <button class="btn btn-outline btn-sm" data-track="${docu.id}">تسجيل الإنجاز</button>
        <button class="btn btn-outline btn-sm" data-edit="${docu.id}">تعديل</button>
        <button class="btn btn-danger btn-sm" data-del="${docu.id}">حذف</button>
      </div>`);
  });
  challengeAdminList.querySelectorAll("[data-track]").forEach(b => b.addEventListener("click", () => openChCompletionPanel(b.dataset.track)));
  challengeAdminList.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editChallenge(b.dataset.edit)));
  challengeAdminList.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => delChallenge(b.dataset.del)));
}

async function editChallenge(id) {
  const snap = await getDoc(doc(db, "challenges", id));
  if (!snap.exists()) return;
  const d = snap.data();
  document.getElementById("ch_id").value = id;
  document.getElementById("ch_title").value = d.title || "";
  document.getElementById("ch_grade").value = d.grade || "1";
  document.getElementById("ch_expires").value = d.expiresAt || "";
  document.getElementById("ch_xp").value = d.xpReward || 5;
  document.getElementById("ch_content").value = d.content || "";
  document.getElementById("chCancelEdit").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function delChallenge(id) {
  if (!confirm("هل تريد حذف هذا التحدي نهائياً؟")) return;
  await deleteDoc(doc(db, "challenges", id));
  loadChallengeAdmin();
}

document.getElementById("chCancelEdit").addEventListener("click", () => {
  challengeForm.reset();
  document.getElementById("ch_id").value = "";
  document.getElementById("chCancelEdit").classList.add("hidden");
});

challengeForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("ch_id").value;
  const payload = {
    title: document.getElementById("ch_title").value.trim(),
    grade: document.getElementById("ch_grade").value,
    expiresAt: document.getElementById("ch_expires").value || null,
    xpReward: Number(document.getElementById("ch_xp").value) || 5,
    content: document.getElementById("ch_content").value.trim(),
    updatedAt: Date.now()
  };
  if (id) {
    await updateDoc(doc(db, "challenges", id), payload);
  } else {
    payload.createdAt = Date.now();
    payload.completedStudentIds = [];
    await addDoc(collection(db, "challenges"), payload);
  }
  challengeForm.reset();
  document.getElementById("ch_id").value = "";
  document.getElementById("chCancelEdit").classList.add("hidden");
  loadChallengeAdmin();
});

async function openChCompletionPanel(id) {
  currentChCompletionId = id;
  const snap = await getDoc(doc(db, "challenges", id));
  if (!snap.exists()) return;
  const d = snap.data();
  document.getElementById("chCompletionTitle").textContent = `${d.title} — ${GRADE_LABELS[d.grade] || d.grade}`;
  document.getElementById("chCompletionPanel").classList.remove("hidden");
  const listEl = document.getElementById("challengeStudentList");
  listEl.innerHTML = `<div class="item-card skeleton h-12"></div>`;
  const studentsSnap = await getDocs(query(collection(db, "students"), where("grade", "==", d.grade)));
  if (studentsSnap.empty) {
    listEl.innerHTML = `<p class="text-sm opacity-60">لا يوجد طلاب في هذه المرحلة.</p>`;
    return;
  }
  const completedIds = d.completedStudentIds || [];
  listEl.innerHTML = "";
  studentsSnap.forEach(docu => {
    const sd = docu.data();
    const checked = completedIds.includes(docu.id) ? "checked" : "";
    listEl.insertAdjacentHTML("beforeend", `
      <label class="option-row">
        <input type="checkbox" class="ch-check" value="${docu.id}" ${checked}>
        <span>${escapeHtml(sd.name)}</span>
        <span class="text-xs opacity-50">(علّم عند الإنجاز)</span>
      </label>`);
  });
  document.getElementById("chCompletionPanel").scrollIntoView({ behavior: "smooth" });
}

document.getElementById("closeChCompletionPanel").addEventListener("click", () => {
  document.getElementById("chCompletionPanel").classList.add("hidden");
  currentChCompletionId = null;
});

document.getElementById("saveChallengeCompletionBtn").addEventListener("click", async () => {
  if (!currentChCompletionId) return;
  const completedIds = [...document.querySelectorAll(".ch-check:checked")].map(c => c.value);
  await updateDoc(doc(db, "challenges", currentChCompletionId), { completedStudentIds: completedIds });
  document.getElementById("challengeSavedMsg").classList.remove("hidden");
  setTimeout(() => document.getElementById("challengeSavedMsg").classList.add("hidden"), 2500);
  loadChallengeAdmin();
});

loadHomeworkAdmin();
loadPaymentRoster();
loadPaymentHistory();
/* =====================================================================
   الفرق / التحالفات
   ===================================================================== */
const teamForm = document.getElementById("teamForm");
const teamsAdminList = document.getElementById("teamsAdminList");
let currentTeamMembersId = null;

async function loadTeamsAdmin() {
  teamsAdminList.innerHTML = `<div class="item-card skeleton h-14"></div>`;
  const snap = await getDocs(collection(db, "teams"));
  if (snap.empty) { teamsAdminList.innerHTML = `<p class="text-sm opacity-60">لا توجد فرق بعد.</p>`; return; }
  teamsAdminList.innerHTML = "";
  snap.forEach(docu => {
    const d = docu.data();
    teamsAdminList.insertAdjacentHTML("beforeend", `
      <div class="item-card">
        <div class="flex-1">
          <div class="font-bold">${escapeHtml(d.name)}</div>
          <div class="text-xs opacity-60">${GRADE_LABELS[d.grade] || d.grade} · الأعضاء: ${(d.memberStudentIds || []).length}</div>
        </div>
        <button class="btn btn-outline btn-sm" data-members="${docu.id}">الأعضاء</button>
        <button class="btn btn-outline btn-sm" data-edit="${docu.id}">تعديل</button>
        <button class="btn btn-danger btn-sm" data-del="${docu.id}">حذف</button>
      </div>`);
  });
  teamsAdminList.querySelectorAll("[data-members]").forEach(b => b.addEventListener("click", () => openTeamMembersPanel(b.dataset.members)));
  teamsAdminList.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editTeam(b.dataset.edit)));
  teamsAdminList.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => delTeam(b.dataset.del)));
}

async function editTeam(id) {
  const snap = await getDoc(doc(db, "teams", id));
  if (!snap.exists()) return;
  const d = snap.data();
  document.getElementById("team_id").value = id;
  document.getElementById("team_name").value = d.name || "";
  document.getElementById("team_grade").value = d.grade || "1";
  document.getElementById("teamCancelEdit").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function delTeam(id) {
  if (!confirm("هل تريد حذف هذا الفريق نهائياً؟")) return;
  await deleteDoc(doc(db, "teams", id));
  loadTeamsAdmin();
}

document.getElementById("teamCancelEdit").addEventListener("click", () => {
  teamForm.reset();
  document.getElementById("team_id").value = "";
  document.getElementById("teamCancelEdit").classList.add("hidden");
});

teamForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("team_id").value;
  const payload = {
    name: document.getElementById("team_name").value.trim(),
    grade: document.getElementById("team_grade").value,
    updatedAt: Date.now()
  };
  if (id) {
    await updateDoc(doc(db, "teams", id), payload);
  } else {
    payload.createdAt = Date.now();
    payload.memberStudentIds = [];
    await addDoc(collection(db, "teams"), payload);
  }
  teamForm.reset();
  document.getElementById("team_id").value = "";
  document.getElementById("teamCancelEdit").classList.add("hidden");
  loadTeamsAdmin();
});

async function openTeamMembersPanel(id) {
  currentTeamMembersId = id;
  const snap = await getDoc(doc(db, "teams", id));
  if (!snap.exists()) return;
  const d = snap.data();
  document.getElementById("teamMembersTitle").textContent = `${d.name} — ${GRADE_LABELS[d.grade] || d.grade}`;
  document.getElementById("teamMembersPanel").classList.remove("hidden");
  const listEl = document.getElementById("teamMembersList");
  listEl.innerHTML = `<div class="item-card skeleton h-12"></div>`;
  const studentsSnap = await getDocs(query(collection(db, "students"), where("grade", "==", d.grade)));
  if (studentsSnap.empty) {
    listEl.innerHTML = `<p class="text-sm opacity-60">لا يوجد طلاب في هذه المرحلة.</p>`;
    return;
  }
  const memberIds = d.memberStudentIds || [];
  listEl.innerHTML = "";
  studentsSnap.forEach(docu => {
    const sd = docu.data();
    const checked = memberIds.includes(docu.id) ? "checked" : "";
    listEl.insertAdjacentHTML("beforeend", `
      <label class="option-row">
        <input type="checkbox" class="team-check" value="${docu.id}" ${checked}>
        <span>${escapeHtml(sd.name)}</span>
      </label>`);
  });
  document.getElementById("teamMembersPanel").scrollIntoView({ behavior: "smooth" });
}

document.getElementById("closeTeamMembersPanel").addEventListener("click", () => {
  document.getElementById("teamMembersPanel").classList.add("hidden");
  currentTeamMembersId = null;
});

document.getElementById("saveTeamMembersBtn").addEventListener("click", async () => {
  if (!currentTeamMembersId) return;
  const memberIds = [...document.querySelectorAll(".team-check:checked")].map(c => c.value);
  await updateDoc(doc(db, "teams", currentTeamMembersId), { memberStudentIds: memberIds });
  document.getElementById("teamMembersSavedMsg").classList.remove("hidden");
  setTimeout(() => document.getElementById("teamMembersSavedMsg").classList.add("hidden"), 2500);
  loadTeamsAdmin();
});

loadChallengeAdmin();
loadTeamsAdmin();

/* =====================================================================
   بنك الأسئلة + توليد امتحان تلقائي
   ===================================================================== */
(function questionBankModule() {
  const bkGrade = document.getElementById("bk_grade");
  if (!bkGrade) return;
  const NO_TOPIC = "بدون تصنيف";

  function norm(t) { return String(t || "").replace(/\s+/g, " ").trim(); }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function parseBulk(raw) {
    const blocks = String(raw || "").split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
    const items = [];
    let invalid = 0;
    let currentTopic = "";
    blocks.forEach(block => {
      const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
      if (lines[0] && lines[0].startsWith("#")) currentTopic = lines.shift().slice(1).trim();
      if (!lines.length) return;
      const text = lines[0];
      const options = [];
      let correctIndex = 0;
      let stars = 0;
      lines.slice(1).forEach((line, i) => {
        if (line.startsWith("*")) { correctIndex = i; stars++; options.push(line.slice(1).trim()); }
        else options.push(line);
      });
      if (options.length < 2 || stars !== 1 || options.some(o => !o)) { invalid++; return; }
      items.push({ text, options, correctIndex, topic: currentTopic });
    });
    return { items, invalid };
  }

  function pickBalanced(pool, n) {
    const groups = {};
    shuffle(pool).forEach(q => {
      const k = q.topic || NO_TOPIC;
      (groups[k] = groups[k] || []).push(q);
    });
    const lists = Object.values(groups);
    lists.forEach(g => g.sort((a, b) => (a.usedCount || 0) - (b.usedCount || 0)));
    const out = [];
    let i = 0;
    while (out.length < n && lists.some(l => l.length)) {
      const l = lists[i % lists.length];
      if (l.length) out.push(l.shift());
      i++;
    }
    return shuffle(out);
  }

  const bkTotal = document.getElementById("bk_total");
  const bkText = document.getElementById("bk_text");
  const bkAddMsg = document.getElementById("bk_addMsg");
  const bkExamSelect = document.getElementById("bk_examSelect");
  const bkTopicsBox = document.getElementById("bk_topics");
  const bkGenMsg = document.getElementById("bk_genMsg");
  const bkFilter = document.getElementById("bk_filter");
  const bkList = document.getElementById("bk_list");
  let bankCache = [];
  let topicsList = [];

  function say(el, ok, msg) {
    el.style.color = ok ? "var(--success)" : "var(--danger)";
    el.textContent = msg;
  }

  function renderTopics() {
    const counts = {};
    bankCache.forEach(q => { const k = q.topic || NO_TOPIC; counts[k] = (counts[k] || 0) + 1; });
    topicsList = Object.keys(counts).sort((a, b) => a.localeCompare(b, "ar"));
    bkTotal.textContent = bankCache.length
      ? `في البنك ${bankCache.length} سؤال في ${topicsList.length} تصنيف.`
      : "البنك فاضي لهذه المرحلة.";
    bkTopicsBox.innerHTML = topicsList.length
      ? topicsList.map((t, i) => `
          <label class="option-row">
            <input type="checkbox" class="bk-topic-check" value="${i}" checked>
            <span>${escapeHtml(t)}</span>
            <span class="text-xs opacity-60">(${counts[t]})</span>
          </label>`).join("")
      : `<p class="text-sm opacity-60">أضف أسئلة للبنك أولاً.</p>`;
    const keep = bkFilter.value;
    bkFilter.innerHTML = `<option value="">كل التصنيفات</option>` +
      topicsList.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
    if (topicsList.includes(keep)) bkFilter.value = keep;
  }

  function renderList() {
    const f = bkFilter.value;
    const rows = bankCache
      .filter(q => !f || (q.topic || NO_TOPIC) === f)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!rows.length) {
      bkList.innerHTML = `<p class="text-sm opacity-60">لا توجد أسئلة.</p>`;
      return;
    }
    bkList.innerHTML = "";
    rows.slice(0, 100).forEach(q => {
      const right = (q.options || [])[q.correctIndex] || "";
      bkList.insertAdjacentHTML("beforeend", `
        <div class="item-card items-start">
          <div class="flex-1">
            <div class="font-bold text-sm">${escapeHtml(q.text)}</div>
            <div class="text-xs opacity-70 mt-1">✅ ${escapeHtml(right)} · 🏷️ ${escapeHtml(q.topic || NO_TOPIC)} · اتستخدم ${q.usedCount || 0} مرة</div>
          </div>
          <button class="btn btn-danger btn-sm" data-bkdel="${q.id}">حذف</button>
        </div>`);
    });
    if (rows.length > 100) {
      bkList.insertAdjacentHTML("beforeend", `<p class="text-xs opacity-60">معروض أول 100 سؤال من ${rows.length}. استخدم الفلتر لتضييق القائمة.</p>`);
    }
    bkList.querySelectorAll("[data-bkdel]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("حذف السؤال من البنك؟")) return;
      await deleteDoc(doc(db, "questionBank", b.dataset.bkdel));
      await loadBank();
    }));
  }

  async function loadBank() {
    bkList.innerHTML = `<div class="item-card skeleton h-14"></div>`;
    const snap = await getDocs(query(collection(db, "questionBank"), where("grade", "==", bkGrade.value)));
    bankCache = [];
    snap.forEach(d => bankCache.push({ id: d.id, ...d.data() }));
    renderTopics();
    renderList();
  }

  async function loadExamOptions() {
    const snap = await getDocs(collection(db, "exams"));
    const opts = [`<option value="">اختر امتحاناً...</option>`];
    snap.forEach(d => {
      const e = d.data();
      opts.push(`<option value="${d.id}">${escapeHtml(e.title || "امتحان")} — ${GRADE_LABELS[e.grade] || e.grade}</option>`);
    });
    bkExamSelect.innerHTML = opts.join("");
  }

  async function addToBank(items, grade) {
    bkGrade.value = grade;
    await loadBank();
    const seen = new Set(bankCache.map(q => norm(q.text)));
    let added = 0;
    let skipped = 0;
    const jobs = [];
    items.forEach(it => {
      const key = norm(it.text);
      if (!key || seen.has(key)) { skipped++; return; }
      seen.add(key);
      added++;
      jobs.push(addDoc(collection(db, "questionBank"), {
        grade,
        text: norm(it.text),
        options: it.options,
        correctIndex: it.correctIndex,
        topic: it.topic || "",
        usedCount: 0,
        createdAt: Date.now()
      }));
    });
    await Promise.all(jobs);
    await loadBank();
    return { added, skipped };
  }

  bkGrade.addEventListener("change", loadBank);
  bkFilter.addEventListener("change", renderList);

  document.getElementById("bk_addBtn").addEventListener("click", async () => {
    const { items, invalid } = parseBulk(bkText.value);
    if (!items.length) {
      say(bkAddMsg, false, invalid
        ? `ما اتعرفش أي سؤال صالح (${invalid} سؤال ناقص أو مفيهوش علامة * واحدة قدام الإجابة الصحيحة).`
        : "الصق الأسئلة الأول.");
      return;
    }
    const r = await addToBank(items, bkGrade.value);
    bkText.value = "";
    say(bkAddMsg, true,
      `✔ اتضاف ${r.added} سؤال للبنك` +
      (r.skipped ? `، وتخطيت ${r.skipped} مكرر` : "") +
      (invalid ? `، وتجاهلت ${invalid} سؤال ناقص أو بدون علامة *` : "") + ".");
  });

  document.getElementById("bk_copyExamBtn").addEventListener("click", async () => {
    const id = bkExamSelect.value;
    if (!id) { say(bkAddMsg, false, "اختر امتحاناً الأول."); return; }
    const snap = await getDoc(doc(db, "exams", id));
    if (!snap.exists()) return;
    const d = snap.data();
    const items = (d.questions || []).map(q => ({
      text: norm(q.text),
      options: q.type === "tf" ? ["صح", "خطأ"] : (q.options || []),
      correctIndex: Number(q.correctIndex) || 0,
      topic: q.topic || ""
    })).filter(it => it.text && it.options.length >= 2);
    const r = await addToBank(items, d.grade);
    say(bkAddMsg, true,
      `✔ اتنسخ ${r.added} سؤال لبنك ${GRADE_LABELS[d.grade] || d.grade}` +
      (r.skipped ? `، وتخطيت ${r.skipped} موجود قبل كده` : "") + ".");
  });

  document.getElementById("bk_genBtn").addEventListener("click", async () => {
    const grade = bkGrade.value;
    const n = Math.max(1, Number(document.getElementById("bk_count").value) || 10);
    const chosen = [...document.querySelectorAll(".bk-topic-check:checked")].map(c => topicsList[Number(c.value)]);
    if (!chosen.length) { say(bkGenMsg, false, "اختر تصنيفاً واحداً على الأقل."); return; }
    const pool = bankCache.filter(q => chosen.includes(q.topic || NO_TOPIC));
    if (!pool.length) { say(bkGenMsg, false, "مفيش أسئلة كفاية في التصنيفات المختارة."); return; }
    const take = Math.min(n, pool.length);
    if (!confirm(`هيتم اختيار ${take} سؤال من ${pool.length} متاح، وإنشاء امتحان جديد يظهر للطلاب فوراً. متأكد؟`)) return;
    const picked = pickBalanced(pool, take);
    const title = document.getElementById("bk_title").value.trim() ||
      `امتحان دوري — ${new Date().toLocaleDateString("ar-EG")}`;
    const duration = Number(document.getElementById("bk_duration").value) || null;
    const questions = picked.map(q => ({
      text: q.text,
      type: "mcq",
      options: q.options,
      correctIndex: q.correctIndex,
      topic: q.topic || ""
    }));
    await addDoc(collection(db, "exams"), {
      title, grade, duration, questions,
      fromBank: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    await Promise.all(picked.map(q => updateDoc(doc(db, "questionBank", q.id), {
      usedCount: (q.usedCount || 0) + 1,
      lastUsedAt: Date.now()
    })));
    document.getElementById("bk_title").value = "";
    say(bkGenMsg, true,
      `✔ تم إنشاء «${title}» بـ ${questions.length} سؤال` +
      (take < n ? ` (البنك فيه ${take} بس)` : "") +
      ". هتلاقيه في تبويب الامتحانات وبيظهر للطلاب دلوقتي.");
    await loadBank();
    loadExamsAdmin();
    loadExamOptions();
    if (typeof loadLessonExamOptions === "function") loadLessonExamOptions();
  });

  loadBank();
  loadExamOptions();
})();
