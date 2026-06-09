const statusEl = document.getElementById("status");
const listEl = document.getElementById("memo-list");
const formEl = document.getElementById("memo-form");
const searchInput = document.getElementById("search-input");

let editingId = null;
let allMemos = [];

function setStatus(message) {
  statusEl.textContent = message || "";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function apiRequest(path, options = {}) {
  const res = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(json.message || res.statusText || "요청 실패");
  }

  if (json.success === false) {
    throw new Error(json.message || "요청 실패");
  }

  return json;
}

function renderMemoList(memos) {
  listEl.innerHTML = "";

  if (memos.length === 0) {
    listEl.innerHTML = '<li class="empty">아직 메모가 없습니다.</li>';
    return;
  }

  for (const memo of memos) {
    const item = document.createElement("li");
    item.className = `memo-card${memo.pinned ? " memo-card--pinned" : ""}`;
    item.innerHTML = `
      <div class="memo-body">
        <strong class="memo-title">${escapeHtml(memo.title)}</strong>
        <p class="memo-content">${escapeHtml(memo.content || "")}</p>
        ${memo.image_url ? `<img class="memo-image" src="${escapeHtml(memo.image_url)}" alt="" />` : ""}
      </div>
      <div class="memo-actions">
        <button type="button" data-action="pin" data-id="${memo.id}">
          ${memo.pinned ? "핀 해제" : "핀"}
        </button>
        <button type="button" data-action="edit" data-id="${memo.id}">수정</button>
        <button type="button" data-action="delete" data-id="${memo.id}">삭제</button>
      </div>
    `;
    listEl.appendChild(item);
  }
}

async function loadMemos() {
  try {
    setStatus("목록 불러오는 중...");
    const result = await apiRequest("/memos");
    allMemos = result.data || [];
    renderMemoList(allMemos);
    setStatus("");
  } catch (err) {
    setStatus(err.message);
  }
}

async function startEdit(id) {
  try {
    const result = await apiRequest(`/memos/${id}`);
    const memo = result.data;

    editingId = memo.id;
    formEl.elements.title.value = memo.title;
    formEl.elements.content.value = memo.content || "";
    formEl.elements.image_url.value = memo.image_url || "";

    document.getElementById("form-title").textContent = "메모 수정";
    document.getElementById("submit-button").textContent = "수정 저장";
    document.getElementById("cancel-edit").hidden = false;

    formEl.elements.title.focus();
  } catch (err) {
    setStatus(err.message);
  }
}

function resetEditMode() {
  editingId = null;
  document.getElementById("form-title").textContent = "새 메모";
  document.getElementById("submit-button").textContent = "저장";
  document.getElementById("cancel-edit").hidden = true;
}

async function deleteMemo(id) {
  if (!confirm("정말 삭제할까요?")) return;

  try {
    setStatus("삭제 중...");
    await apiRequest(`/memos/${id}`, { method: "DELETE" });
    await loadMemos();
    setStatus("삭제했습니다.");
  } catch (err) {
    setStatus(err.message);
  }
}

async function togglePin(id) {
  try {
    const result = await apiRequest(`/memos/${id}`);
    const memo = result.data;

    await apiRequest(`/memos/${id}`, {
      method: "PUT",
      body: JSON.stringify({
        title: memo.title,
        content: memo.content || "",
        pinned: !memo.pinned,
        image_url: memo.image_url ?? null,
      }),
    });

    await loadMemos();
  } catch (err) {
    setStatus(err.message);
  }
}

// 폼 제출 (생성 / 수정)
formEl.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(formEl);
  const title = formData.get("title").trim();
  const content = formData.get("content").trim();
  const imageUrl = formData.get("image_url").trim() || null;

  if (!title) {
    setStatus("제목은 필수입니다.");
    return;
  }

  try {
    setStatus("저장 중...");

    if (editingId) {
      const current = await apiRequest(`/memos/${editingId}`);
      await apiRequest(`/memos/${editingId}`, {
        method: "PUT",
        body: JSON.stringify({
          title,
          content,
          pinned: Boolean(current.data.pinned),
          image_url: imageUrl ?? current.data.image_url ?? null,
        }),
      });
      resetEditMode();
    } else {
      await apiRequest("/memos", {
        method: "POST",
        body: JSON.stringify({ title, content, image_url: imageUrl }),
      });
    }

    formEl.reset();
    await loadMemos();
    setStatus("저장했습니다.");
  } catch (err) {
    setStatus(err.message);
  }
});

// 취소 버튼
document.getElementById("cancel-edit").addEventListener("click", () => {
  resetEditMode();
  formEl.reset();
  setStatus("");
});

// 이벤트 위임 (수정 / 삭제 / 핀)
listEl.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = Number(button.dataset.id);
  const action = button.dataset.action;

  if (action === "edit") await startEdit(id);
  if (action === "delete") await deleteMemo(id);
  if (action === "pin") await togglePin(id);
});

// ESC로 수정 취소
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && editingId) {
    resetEditMode();
    formEl.reset();
    setStatus("수정을 취소했습니다.");
  }
});

// 제목 검색 필터
searchInput.addEventListener("input", () => {
  const keyword = searchInput.value.trim().toLowerCase();
  const filtered = allMemos.filter((memo) =>
    memo.title.toLowerCase().includes(keyword)
  );
  renderMemoList(filtered);
});

loadMemos();
