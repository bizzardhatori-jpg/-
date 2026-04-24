import { A as renderList, K as ref, O as openBlock, T as onMounted, Y as unref, _ as defineComponent, f as createCommentVNode, g as createVNode, l as computed, o as Fragment, p as createElementBlock, pt as toDisplayString, r as useRouter, u as createBaseVNode } from "./vue-router-i_QhZ-VQ.js";
//#region src/renderer/src/features/history/useHistory.ts
var PAGE_SIZE = 20;
function useHistory() {
	const list = ref([]);
	const total = ref(0);
	const currentPage = ref(1);
	const loading = ref(false);
	const expandedId = ref(null);
	const currentDetail = ref(null);
	const detailLoading = ref(false);
	const hasMore = computed(() => list.value.length < total.value);
	async function loadList(page = 1) {
		loading.value = true;
		try {
			const result = await window.electron.historyDb.getList(page, PAGE_SIZE);
			if (page === 1) list.value = result.rows;
			else list.value.push(...result.rows);
			total.value = result.total;
			currentPage.value = page;
		} finally {
			loading.value = false;
		}
	}
	async function toggleDetail(id) {
		if (expandedId.value === id) {
			expandedId.value = null;
			currentDetail.value = null;
			return;
		}
		expandedId.value = id;
		detailLoading.value = true;
		try {
			currentDetail.value = await window.electron.historyDb.getDetail(id);
		} finally {
			detailLoading.value = false;
		}
	}
	async function loadMore() {
		if (hasMore.value && !loading.value) await loadList(currentPage.value + 1);
	}
	return {
		list,
		total,
		loading,
		hasMore,
		expandedId,
		currentDetail,
		detailLoading,
		loadList,
		toggleDetail,
		loadMore
	};
}
//#endregion
//#region src/renderer/src/features/history/HistoryGridReadOnly.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$1 = { class: "overflow-x-auto" };
var _hoisted_2$1 = { class: "border-collapse text-sm" };
var _hoisted_3$1 = { class: "px-2 py-1 text-secondary text-xs whitespace-nowrap" };
var _hoisted_4$1 = { class: "text-data font-mono tabular-nums" };
//#endregion
//#region src/renderer/src/features/history/HistoryGridReadOnly.vue
var HistoryGridReadOnly_default = /* @__PURE__ */ defineComponent({
	__name: "HistoryGridReadOnly",
	props: {
		gridData: {},
		targets: {},
		drugs: {}
	},
	setup(__props) {
		const props = __props;
		function getCellValue(targetIndex, drugKey) {
			const val = props.gridData[`${targetIndex}:${drugKey}`];
			return val ? parseInt(val, 10) || 0 : 0;
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$1, [createBaseVNode("table", _hoisted_2$1, [createBaseVNode("thead", null, [createBaseVNode("tr", null, [_cache[0] || (_cache[0] = createBaseVNode("th", { class: "px-2 py-1 text-secondary text-xs" }, null, -1)), (openBlock(true), createElementBlock(Fragment, null, renderList(__props.drugs, (drug) => {
				return openBlock(), createElementBlock("th", {
					key: drug.key,
					class: "px-2 py-1 text-secondary text-xs text-center min-w-[48px]"
				}, toDisplayString(drug.name), 1);
			}), 128))])]), createBaseVNode("tbody", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(__props.targets, (target, tIdx) => {
				return openBlock(), createElementBlock("tr", { key: tIdx }, [createBaseVNode("td", _hoisted_3$1, toDisplayString(target), 1), (openBlock(true), createElementBlock(Fragment, null, renderList(__props.drugs, (drug) => {
					return openBlock(), createElementBlock("td", {
						key: drug.key,
						class: "px-2 py-1 text-center bg-cell border border-grid min-w-[48px]"
					}, [createBaseVNode("span", _hoisted_4$1, toDisplayString(getCellValue(tIdx, drug.key)), 1)]);
				}), 128))]);
			}), 128))])])]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/history/HistoryPage.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1 = {
	class: "h-screen flex flex-col",
	style: { "background": "#0d1117" }
};
var _hoisted_2 = {
	class: "flex items-center px-4 py-3",
	style: { "border-bottom": "1px solid #30363d" }
};
var _hoisted_3 = { class: "flex-1 overflow-y-auto p-4" };
var _hoisted_4 = {
	key: 0,
	class: "flex items-center justify-center h-full"
};
var _hoisted_5 = {
	key: 1,
	class: "space-y-2 max-w-3xl mx-auto"
};
var _hoisted_6 = ["onClick"];
var _hoisted_7 = { class: "px-4 py-3" };
var _hoisted_8 = { class: "flex items-center gap-4 text-sm" };
var _hoisted_9 = { style: { "color": "#e0e0e0" } };
var _hoisted_10 = { style: { "color": "#8892a0" } };
var _hoisted_11 = {
	class: "mt-1 text-xs",
	style: { "color": "#8892a0" }
};
var _hoisted_12 = {
	key: 0,
	class: "px-4 pb-4",
	style: { "border-top": "1px solid #30363d" }
};
var _hoisted_13 = {
	key: 0,
	class: "py-4 text-center text-xs",
	style: { "color": "#8892a0" }
};
var _hoisted_14 = {
	key: 1,
	class: "pt-3"
};
var _hoisted_15 = {
	key: 2,
	class: "py-4 text-center text-xs",
	style: { "color": "#f85149" }
};
var _hoisted_16 = {
	key: 0,
	class: "text-center py-4"
};
var _hoisted_17 = ["disabled"];
var _hoisted_18 = {
	key: 2,
	class: "flex items-center justify-center h-full"
};
//#endregion
//#region src/renderer/src/features/history/HistoryPage.vue
var HistoryPage_default = /* @__PURE__ */ defineComponent({
	__name: "HistoryPage",
	setup(__props) {
		const router = useRouter();
		const { list, loading, hasMore, expandedId, currentDetail, detailLoading, loadList, toggleDetail, loadMore } = useHistory();
		function formatLocalTime(isoString) {
			return new Date(isoString).toLocaleString("zh-CN", {
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit",
				hour12: false
			});
		}
		function parseTargetNames(json) {
			try {
				return JSON.parse(json);
			} catch {
				return [];
			}
		}
		function parseDrugNames(json) {
			try {
				return JSON.parse(json);
			} catch {
				return [];
			}
		}
		function parseGridData(json) {
			try {
				return JSON.parse(json);
			} catch {
				return {};
			}
		}
		onMounted(() => {
			loadList();
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1, [createBaseVNode("header", _hoisted_2, [
				createBaseVNode("button", {
					class: "text-sm px-3 py-1 rounded transition-colors",
					style: { "color": "#8b949e" },
					onMouseenter: _cache[0] || (_cache[0] = ($event) => $event.currentTarget.style.color = "#58a6ff"),
					onMouseleave: _cache[1] || (_cache[1] = ($event) => $event.currentTarget.style.color = "#8b949e"),
					onClick: _cache[2] || (_cache[2] = ($event) => unref(router).push("/lobby"))
				}, " ← 返回大厅 ", 32),
				_cache[4] || (_cache[4] = createBaseVNode("h1", {
					class: "flex-1 text-center text-base font-medium",
					style: { "color": "#e0e0e0" }
				}, "历史记录", -1)),
				_cache[5] || (_cache[5] = createBaseVNode("div", { class: "w-[72px]" }, null, -1))
			]), createBaseVNode("main", _hoisted_3, [!unref(loading) && unref(list).length === 0 ? (openBlock(), createElementBlock("div", _hoisted_4, [..._cache[6] || (_cache[6] = [createBaseVNode("p", { style: { "color": "#8892a0" } }, "暂无历史记录", -1)])])) : (openBlock(), createElementBlock("div", _hoisted_5, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(list), (item) => {
				return openBlock(), createElementBlock("div", {
					key: item.id,
					class: "rounded-lg cursor-pointer transition-colors",
					style: {
						"background": "#161b22",
						"border": "1px solid #30363d"
					},
					onClick: ($event) => unref(toggleDetail)(item.id)
				}, [createBaseVNode("div", _hoisted_7, [createBaseVNode("div", _hoisted_8, [createBaseVNode("span", _hoisted_9, toDisplayString(formatLocalTime(item.timestamp)), 1), createBaseVNode("span", _hoisted_10, "房间 " + toDisplayString(item.roomId), 1)]), createBaseVNode("p", _hoisted_11, toDisplayString(parseTargetNames(item.targetNames).join(", ")), 1)]), unref(expandedId) === item.id ? (openBlock(), createElementBlock("div", _hoisted_12, [unref(detailLoading) ? (openBlock(), createElementBlock("div", _hoisted_13, " 加载中... ")) : unref(currentDetail) ? (openBlock(), createElementBlock("div", _hoisted_14, [createVNode(HistoryGridReadOnly_default, {
					"grid-data": parseGridData(unref(currentDetail).gridData),
					targets: parseTargetNames(unref(currentDetail).targetNames),
					drugs: parseDrugNames(unref(currentDetail).drugNames)
				}, null, 8, [
					"grid-data",
					"targets",
					"drugs"
				])])) : (openBlock(), createElementBlock("div", _hoisted_15, " 数据损坏，无法显示 "))])) : createCommentVNode("", true)], 8, _hoisted_6);
			}), 128)), unref(hasMore) ? (openBlock(), createElementBlock("div", _hoisted_16, [createBaseVNode("button", {
				class: "text-sm px-4 py-2 rounded transition-colors",
				style: {
					"color": "#58a6ff",
					"border": "1px solid #30363d"
				},
				disabled: unref(loading),
				onClick: _cache[3] || (_cache[3] = (...args) => unref(loadMore) && unref(loadMore)(...args))
			}, toDisplayString(unref(loading) ? "加载中..." : "加载更多"), 9, _hoisted_17)])) : createCommentVNode("", true)])), unref(loading) && unref(list).length === 0 ? (openBlock(), createElementBlock("div", _hoisted_18, [..._cache[7] || (_cache[7] = [createBaseVNode("p", { style: { "color": "#8892a0" } }, "加载中...", -1)])])) : createCommentVNode("", true)])]);
		};
	}
});
//#endregion
export { HistoryPage_default as default };
