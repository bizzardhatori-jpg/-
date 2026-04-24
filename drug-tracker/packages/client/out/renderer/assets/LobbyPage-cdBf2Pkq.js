import { f as useToast, l as useAuthStore, n as useApi, r as router, s as useConfigStore } from "./useApi-BaUx4H53.js";
import { A as renderList, K as ref, O as openBlock, R as withDirectives, T as onMounted, Y as unref, _ as defineComponent, d as createBlock, dt as normalizeClass, f as createCommentVNode, g as createVNode, h as createTextVNode, l as computed, o as Fragment, p as createElementBlock, pt as toDisplayString, r as useRouter, u as createBaseVNode } from "./vue-router-i_QhZ-VQ.js";
import { a as vModelText, r as useConfirmDialog, s as withModifiers, t as _plugin_vue_export_helper_default } from "./index-DlXtZ_4x.js";
import { a as useRoomStore, o as SOCKET_EVENTS, t as useWebSocket } from "./useWebSocket-eiHelpLj.js";
//#region ../shared/src/utils/validators.ts
/** 校验房间号：4-6位纯数字 */
function isValidRoomId(id) {
	return /^\d{4,6}$/.test(id);
}
/** 校验房间密码：4-8位纯数字 */
function isValidRoomPassword(password) {
	return /^\d{4,8}$/.test(password);
}
//#endregion
//#region src/renderer/src/shared/components/VipStatusBadge.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$8 = {
	key: 0,
	class: "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium text-white",
	style: { "background": "#238636" }
};
//#endregion
//#region src/renderer/src/shared/components/VipStatusBadge.vue
var VipStatusBadge_default = /* @__PURE__ */ defineComponent({
	__name: "VipStatusBadge",
	setup(__props) {
		const authStore = useAuthStore();
		return (_ctx, _cache) => {
			return unref(authStore).isVip && !unref(authStore).isVipExpired ? (openBlock(), createElementBlock("span", _hoisted_1$8, " VIP ")) : createCommentVNode("", true);
		};
	}
});
//#endregion
//#region src/renderer/src/features/room/UserProfilePanel.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$7 = {
	class: "w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold mb-3",
	style: {
		"background": "#161b22",
		"border": "2px solid #30363d",
		"color": "#e6edf3"
	}
};
var _hoisted_2$6 = {
	class: "text-base font-semibold mb-1",
	style: { "color": "#e6edf3" }
};
var _hoisted_3$5 = {
	key: 0,
	class: "text-xs mt-1",
	style: { "color": "#8b949e" }
};
var _hoisted_4$3 = {
	key: 1,
	class: "text-xs mt-1",
	style: { "color": "#f44336" }
};
//#endregion
//#region src/renderer/src/features/room/UserProfilePanel.vue
var UserProfilePanel_default = /* @__PURE__ */ defineComponent({
	__name: "UserProfilePanel",
	setup(__props) {
		const authStore = useAuthStore();
		const initial = computed(() => {
			const name = authStore.user?.username;
			return name ? name.charAt(0).toUpperCase() : "?";
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", null, [
				createBaseVNode("div", _hoisted_1$7, toDisplayString(initial.value), 1),
				createBaseVNode("p", _hoisted_2$6, toDisplayString(unref(authStore).user?.username || "未知用户"), 1),
				createVNode(VipStatusBadge_default),
				unref(authStore).isVip && !unref(authStore).isVipExpired ? (openBlock(), createElementBlock("p", _hoisted_3$5, toDisplayString(unref(authStore).vipDisplayStatus), 1)) : unref(authStore).isVipExpired ? (openBlock(), createElementBlock("p", _hoisted_4$3, " 已过期 ")) : createCommentVNode("", true)
			]);
		};
	}
});
//#endregion
//#region src/renderer/src/features/room/JoinRoomCard.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$6 = { class: "flex items-center gap-2" };
var _hoisted_2$5 = ["disabled"];
var _hoisted_3$4 = {
	key: 0,
	class: "text-xs mt-2",
	style: { "color": "#f85149" }
};
//#endregion
//#region src/renderer/src/features/room/JoinRoomCard.vue
var JoinRoomCard_default = /* @__PURE__ */ defineComponent({
	__name: "JoinRoomCard",
	setup(__props) {
		const apiClient = useApi();
		const { socket } = useWebSocket();
		const roomStore = useRoomStore();
		const toast = useToast();
		const { confirm } = useConfirmDialog();
		const roomId = ref("");
		const password = ref("");
		const error = ref("");
		const loading = ref(false);
		async function handleJoin() {
			if (!roomId.value || !password.value) {
				toast.error("请填写房间号和密码");
				return;
			}
			if (!isValidRoomId(roomId.value)) {
				error.value = "房间号为4-6位数字";
				return;
			}
			if (!isValidRoomPassword(password.value)) {
				error.value = "密码为4-8位数字";
				return;
			}
			error.value = "";
			loading.value = true;
			try {
				const res = await apiClient.post("/api/rooms/join", {
					roomId: roomId.value,
					password: password.value
				});
				roomStore.setJoinedRoom({
					roomId: res.data.data.roomId,
					hostUsername: res.data.data.hostUsername || "",
					members: res.data.data.members
				});
				socket.value?.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId: roomId.value });
				router.replace("/battle");
			} catch (err) {
				const axiosErr = err;
				if (axiosErr.response?.data?.error === "ROOM_EXISTS" && axiosErr.response.data.data?.roomId) {
					const existingRoomId = axiosErr.response.data.data.roomId;
					if (await confirm({
						title: "存在进行中的房间",
						message: `您已有一个进行中的房间（${existingRoomId}）。需要先退出旧房间才能加入新房间。\n\n确定退出旧房间并加入新房间吗？`,
						confirmText: "退出旧房间并加入",
						confirmVariant: "danger"
					})) {
						socket.value?.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomId: existingRoomId });
						roomStore.clearRoom();
						await new Promise((resolve) => setTimeout(resolve, 500));
						loading.value = false;
						await handleJoin();
					}
					return;
				}
				const message = err instanceof Error ? err.message : "加入房间失败";
				toast.error(message);
			} finally {
				loading.value = false;
			}
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", {
				class: "w-full max-w-xl rounded-lg p-6 cursor-pointer transition-all duration-200",
				style: {
					"background": "#161b22",
					"border": "1px solid #30363d"
				},
				onMouseenter: _cache[8] || (_cache[8] = ($event) => {
					$event.currentTarget.style.borderColor = "#58a6ff";
					$event.currentTarget.style.background = "#1c2333";
					$event.currentTarget.style.transform = "translateY(-2px)";
					$event.currentTarget.style.boxShadow = "0 4px 16px rgba(0,0,0,0.3)";
				}),
				onMouseleave: _cache[9] || (_cache[9] = ($event) => {
					$event.currentTarget.style.borderColor = "#30363d";
					$event.currentTarget.style.background = "#161b22";
					$event.currentTarget.style.transform = "";
					$event.currentTarget.style.boxShadow = "";
				})
			}, [
				_cache[10] || (_cache[10] = createBaseVNode("h3", {
					class: "font-semibold mb-2",
					style: {
						"color": "#e6edf3",
						"font-size": "16px"
					}
				}, " 加入房间 ", -1)),
				_cache[11] || (_cache[11] = createBaseVNode("p", {
					class: "text-[13px] leading-relaxed mb-3",
					style: { "color": "#8b949e" }
				}, " 输入房号和密码，加入队友创建的房间 ", -1)),
				createBaseVNode("div", _hoisted_1$6, [
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => roomId.value = $event),
						type: "text",
						maxlength: "6",
						placeholder: "房号",
						class: "w-[100px] shrink-0 px-3 py-2 rounded-md text-sm outline-none transition-colors",
						style: {
							"background": "#0d1117",
							"border": "1px solid #30363d",
							"color": "#e6edf3"
						},
						onFocus: _cache[1] || (_cache[1] = ($event) => $event.target.style.borderColor = "#58a6ff"),
						onBlur: _cache[2] || (_cache[2] = ($event) => $event.target.style.borderColor = "#30363d")
					}, null, 544), [[vModelText, roomId.value]]),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => password.value = $event),
						type: "password",
						maxlength: "8",
						placeholder: "密码",
						class: "flex-1 px-3 py-2 rounded-md text-sm outline-none transition-colors",
						style: {
							"background": "#0d1117",
							"border": "1px solid #30363d",
							"color": "#e6edf3"
						},
						onFocus: _cache[4] || (_cache[4] = ($event) => $event.target.style.borderColor = "#58a6ff"),
						onBlur: _cache[5] || (_cache[5] = ($event) => $event.target.style.borderColor = "#30363d")
					}, null, 544), [[vModelText, password.value]]),
					createBaseVNode("button", {
						disabled: loading.value,
						class: "shrink-0 px-4 py-2 rounded-md font-medium text-sm text-white transition-colors disabled:opacity-50",
						style: { "background": "#238636" },
						onMouseenter: _cache[6] || (_cache[6] = ($event) => $event.currentTarget.style.background = "#2ea043"),
						onMouseleave: _cache[7] || (_cache[7] = ($event) => $event.currentTarget.style.background = "#238636"),
						onClick: handleJoin
					}, toDisplayString(loading.value ? "加入中..." : "加入"), 41, _hoisted_2$5)
				]),
				error.value ? (openBlock(), createElementBlock("p", _hoisted_3$4, toDisplayString(error.value), 1)) : createCommentVNode("", true)
			], 32);
		};
	}
});
//#endregion
//#region src/renderer/src/features/room/CreateRoomCard.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$5 = {
	key: 0,
	class: "w-full max-w-xl rounded-lg p-6 opacity-50 cursor-not-allowed",
	style: {
		"background": "#161b22",
		"border": "1px solid #30363d"
	}
};
var _hoisted_2$4 = {
	class: "text-[13px] leading-relaxed",
	style: { "color": "#8b949e" }
};
var _hoisted_3$3 = { class: "flex items-center gap-2" };
var _hoisted_4$2 = ["maxlength"];
var _hoisted_5$2 = ["disabled"];
var _hoisted_6$2 = {
	key: 0,
	class: "text-xs mt-2",
	style: { "color": "#f85149" }
};
//#endregion
//#region src/renderer/src/features/room/CreateRoomCard.vue
var CreateRoomCard_default = /* @__PURE__ */ defineComponent({
	__name: "CreateRoomCard",
	setup(__props) {
		const apiClient = useApi();
		const { socket } = useWebSocket();
		const roomStore = useRoomStore();
		const authStore = useAuthStore();
		const toast = useToast();
		const { confirm } = useConfirmDialog();
		const password = ref("");
		const error = ref("");
		const loading = ref(false);
		const PASSWORD_REGEX = new RegExp(`^\\d{4,8}$`);
		async function handleCreate() {
			if (!password.value) {
				toast.error("请设置房间密码");
				return;
			}
			if (!PASSWORD_REGEX.test(password.value)) {
				error.value = `密码须为 4-8 位纯数字`;
				return;
			}
			if (loading.value) return;
			error.value = "";
			loading.value = true;
			try {
				const { roomId, password: pwd } = (await apiClient.post("/api/rooms", { password: password.value })).data.data;
				roomStore.setCreatedRoom(roomId, pwd, authStore.user.username, [{
					userId: authStore.userId,
					username: authStore.user.username,
					isHost: true,
					isOnline: true
				}]);
				socket.value?.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId });
				toast.success("房间创建成功");
				router.replace("/battle");
			} catch (err) {
				const axiosErr = err;
				if (axiosErr.response?.data?.error === "ROOM_EXISTS" && axiosErr.response.data.data?.roomId) {
					const existingRoomId = axiosErr.response.data.data.roomId;
					if (await confirm({
						title: "存在进行中的房间",
						message: `您已有一个进行中的房间（${existingRoomId}）。需要先退出旧房间才能创建新房间。\n\n确定退出旧房间并创建新房间吗？`,
						confirmText: "退出旧房间并创建",
						confirmVariant: "danger"
					})) {
						socket.value?.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomId: existingRoomId });
						roomStore.clearRoom();
						await new Promise((resolve) => setTimeout(resolve, 500));
						loading.value = false;
						await handleCreate();
					}
					return;
				}
				const e = err;
				toast.error(e.message);
			} finally {
				loading.value = false;
			}
		}
		return (_ctx, _cache) => {
			return !unref(authStore).isVip || unref(authStore).isVipExpired ? (openBlock(), createElementBlock("div", _hoisted_1$5, [
				_cache[8] || (_cache[8] = createBaseVNode("h3", {
					class: "font-semibold mb-2 flex items-center gap-2",
					style: {
						"color": "#e6edf3",
						"font-size": "16px"
					}
				}, [createTextVNode(" 创建房间 "), createBaseVNode("span", { style: { "font-size": "14px" } }, "🔒")], -1)),
				createBaseVNode("p", _hoisted_2$4, toDisplayString(unref(authStore).isVipExpired ? "VIP 已过期，请续费后使用此功能" : "需要激活 VIP 后使用此功能"), 1),
				_cache[9] || (_cache[9] = createBaseVNode("div", {
					class: "flex items-center gap-1 text-xs mt-2",
					style: { "color": "#8b949e" }
				}, " 🔒 需要 VIP 权限 ", -1))
			])) : (openBlock(), createElementBlock("div", {
				key: 1,
				class: "w-full max-w-xl rounded-lg p-6 cursor-pointer transition-all duration-200",
				style: {
					"background": "#161b22",
					"border": "1px solid #30363d"
				},
				onMouseenter: _cache[6] || (_cache[6] = ($event) => {
					$event.currentTarget.style.borderColor = "#58a6ff";
					$event.currentTarget.style.background = "#1c2333";
					$event.currentTarget.style.transform = "translateY(-2px)";
					$event.currentTarget.style.boxShadow = "0 4px 16px rgba(0,0,0,0.3)";
				}),
				onMouseleave: _cache[7] || (_cache[7] = ($event) => {
					$event.currentTarget.style.borderColor = "#30363d";
					$event.currentTarget.style.background = "#161b22";
					$event.currentTarget.style.transform = "";
					$event.currentTarget.style.boxShadow = "";
				})
			}, [
				_cache[10] || (_cache[10] = createBaseVNode("h3", {
					class: "font-semibold mb-2",
					style: {
						"color": "#e6edf3",
						"font-size": "16px"
					}
				}, " 创建房间 ", -1)),
				_cache[11] || (_cache[11] = createBaseVNode("p", {
					class: "text-[13px] leading-relaxed mb-3",
					style: { "color": "#8b949e" }
				}, " 创建新房间并邀请队友加入（仅 VIP） ", -1)),
				createBaseVNode("div", _hoisted_3$3, [withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => password.value = $event),
					type: "text",
					inputmode: "numeric",
					maxlength: unref(8),
					placeholder: "设置房间密码",
					class: "flex-1 px-3 py-2 rounded-md text-sm outline-none transition-colors",
					style: {
						"background": "#0d1117",
						"border": "1px solid #30363d",
						"color": "#e6edf3"
					},
					onInput: _cache[1] || (_cache[1] = ($event) => error.value = ""),
					onFocus: _cache[2] || (_cache[2] = ($event) => $event.target.style.borderColor = "#58a6ff"),
					onBlur: _cache[3] || (_cache[3] = ($event) => $event.target.style.borderColor = "#30363d")
				}, null, 40, _hoisted_4$2), [[vModelText, password.value]]), createBaseVNode("button", {
					disabled: loading.value || !password.value,
					class: "shrink-0 px-4 py-2 rounded-md font-medium text-sm text-white transition-colors disabled:opacity-50",
					style: { "background": "#238636" },
					onMouseenter: _cache[4] || (_cache[4] = ($event) => $event.currentTarget.style.background = "#2ea043"),
					onMouseleave: _cache[5] || (_cache[5] = ($event) => $event.currentTarget.style.background = "#238636"),
					onClick: handleCreate
				}, toDisplayString(loading.value ? "创建中..." : "创建"), 41, _hoisted_5$2)]),
				error.value ? (openBlock(), createElementBlock("p", _hoisted_6$2, toDisplayString(error.value), 1)) : createCommentVNode("", true)
			], 32));
		};
	}
});
//#endregion
//#region src/renderer/src/shared/components/VipBanner.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$4 = {
	key: 0,
	class: "w-full px-4 py-3 flex items-center justify-between rounded",
	style: {
		"background": "#FFF2F0",
		"border": "1px solid #FFCCC7"
	}
};
//#endregion
//#region src/renderer/src/shared/components/VipBanner.vue
var VipBanner_default = /* @__PURE__ */ defineComponent({
	__name: "VipBanner",
	emits: ["activate-click"],
	setup(__props) {
		const authStore = useAuthStore();
		return (_ctx, _cache) => {
			return unref(authStore).isVipExpired ? (openBlock(), createElementBlock("div", _hoisted_1$4, [_cache[1] || (_cache[1] = createBaseVNode("span", { style: {
				"color": "#F5222D",
				"font-weight": "600",
				"font-size": "13px"
			} }, "VIP 已过期，请续费以继续创建房间", -1)), createBaseVNode("button", {
				class: "px-3 py-1 rounded text-sm font-medium",
				style: {
					"background": "#F5222D",
					"color": "#fff"
				},
				onClick: _cache[0] || (_cache[0] = ($event) => _ctx.$emit("activate-click"))
			}, " 立即激活 ")])) : createCommentVNode("", true);
		};
	}
});
//#endregion
//#region src/renderer/src/features/auth/CdkInput.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$3 = ["disabled"];
var _hoisted_2$3 = {
	key: 0,
	class: "w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"
};
var _hoisted_3$2 = {
	key: 0,
	class: "text-[12px] text-[#f44336]"
};
//#endregion
//#region src/renderer/src/features/auth/CdkInput.vue
var CdkInput_default = /* @__PURE__ */ defineComponent({
	__name: "CdkInput",
	setup(__props) {
		const authStore = useAuthStore();
		const toast = useToast();
		const cdkCode = ref("");
		const error = ref("");
		const submitting = ref(false);
		function validate() {
			if (!cdkCode.value.trim()) {
				error.value = "请输入卡密";
				return false;
			}
			error.value = "";
			return true;
		}
		async function handleSubmit() {
			if (!validate() || submitting.value) return;
			submitting.value = true;
			error.value = "";
			try {
				const sanitizedCode = cdkCode.value.trim().toUpperCase();
				await authStore.activateCdk(sanitizedCode);
				toast.success("VIP 激活成功");
				cdkCode.value = "";
			} catch (err) {
				const msg = err.message || "激活失败";
				toast.error(msg);
				error.value = msg;
			} finally {
				submitting.value = false;
			}
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("form", {
				onSubmit: withModifiers(handleSubmit, ["prevent"]),
				class: "flex flex-col gap-2"
			}, [
				_cache[1] || (_cache[1] = createBaseVNode("label", { class: "text-[13px] text-[#b0b8c4]" }, "卡密激活", -1)),
				withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => cdkCode.value = $event),
					type: "text",
					placeholder: "请输入卡密",
					autocomplete: "off",
					class: normalizeClass(["h-[36px] px-3 rounded-[6px] bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors w-full", error.value ? "border-[#f44336]" : "border-[#30363d] focus:border-[#58a6ff]"])
				}, null, 2), [[vModelText, cdkCode.value]]),
				createBaseVNode("button", {
					type: "submit",
					disabled: submitting.value,
					class: "h-[36px] w-full rounded-[6px] bg-[#238636] hover:bg-[#2ea043] text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
				}, [submitting.value ? (openBlock(), createElementBlock("div", _hoisted_2$3)) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [createTextVNode("激活")], 64))], 8, _hoisted_1$3),
				error.value ? (openBlock(), createElementBlock("p", _hoisted_3$2, toDisplayString(error.value), 1)) : createCommentVNode("", true)
			], 32);
		};
	}
});
//#endregion
//#region src/renderer/src/features/settings/DrugTemplateEditor.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$2 = { class: "fixed inset-0 z-50 flex items-center justify-center bg-black/50" };
var _hoisted_2$2 = { class: "bg-gray-800 rounded-lg p-6 w-96 max-h-[80vh] overflow-y-auto" };
var _hoisted_3$1 = { class: "mb-4" };
var _hoisted_4$1 = { class: "space-y-2" };
var _hoisted_5$1 = ["onUpdate:modelValue", "placeholder"];
var _hoisted_6$1 = { class: "mb-4" };
var _hoisted_7$1 = { class: "space-y-1" };
var _hoisted_8$1 = ["checked", "onChange"];
var _hoisted_9 = { class: "text-sm text-gray-200" };
var _hoisted_10 = {
	key: 0,
	class: "mb-4"
};
var _hoisted_11 = { class: "space-y-1" };
var _hoisted_12 = { class: "text-sm text-gray-200" };
var _hoisted_13 = { class: "flex gap-1" };
var _hoisted_14 = ["disabled", "onClick"];
var _hoisted_15 = ["disabled", "onClick"];
//#endregion
//#region src/renderer/src/features/settings/DrugTemplateEditor.vue
var DrugTemplateEditor_default = /* @__PURE__ */ defineComponent({
	__name: "DrugTemplateEditor",
	emits: ["close"],
	setup(__props, { emit: __emit }) {
		const emit = __emit;
		const configStore = useConfigStore();
		const editDrugs = ref([...configStore.currentTemplate.drugs]);
		const editTargets = ref([...configStore.currentTemplate.targets]);
		function isDrugSelected(key) {
			return editDrugs.value.includes(key);
		}
		function toggleDrug(key) {
			const idx = editDrugs.value.indexOf(key);
			if (idx >= 0) editDrugs.value.splice(idx, 1);
			else editDrugs.value.push(key);
		}
		function moveUp(index) {
			if (index <= 0) return;
			const arr = editDrugs.value;
			[arr[index - 1], arr[index]] = [arr[index], arr[index - 1]];
		}
		function moveDown(index) {
			const arr = editDrugs.value;
			if (index >= arr.length - 1) return;
			[arr[index], arr[index + 1]] = [arr[index + 1], arr[index]];
		}
		function handleSave() {
			configStore.updateTemplate({
				drugs: [...editDrugs.value],
				targets: [...editTargets.value]
			});
			emit("close");
		}
		function handleCancel() {
			emit("close");
		}
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$2, [createBaseVNode("div", _hoisted_2$2, [
				_cache[3] || (_cache[3] = createBaseVNode("h2", { class: "text-lg font-bold text-white mb-4" }, "编辑模板", -1)),
				createBaseVNode("div", _hoisted_3$1, [_cache[0] || (_cache[0] = createBaseVNode("h3", { class: "text-sm font-medium text-gray-300 mb-2" }, "目标称呼", -1)), createBaseVNode("div", _hoisted_4$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(editTargets.value, (_, idx) => {
					return withDirectives((openBlock(), createElementBlock("input", {
						key: idx,
						"onUpdate:modelValue": ($event) => editTargets.value[idx] = $event,
						type: "text",
						class: "w-full px-3 py-1.5 text-sm rounded bg-gray-700 text-white border border-gray-600 focus:border-blue-500 focus:outline-none",
						placeholder: `目标 ${idx + 1}`
					}, null, 8, _hoisted_5$1)), [[vModelText, editTargets.value[idx]]]);
				}), 128))])]),
				createBaseVNode("div", _hoisted_6$1, [_cache[1] || (_cache[1] = createBaseVNode("h3", { class: "text-sm font-medium text-gray-300 mb-2" }, "可用药品", -1)), createBaseVNode("div", _hoisted_7$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(unref(configStore).drugDictionary, (drug) => {
					return openBlock(), createElementBlock("label", {
						key: drug.key,
						class: "flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-700 cursor-pointer"
					}, [createBaseVNode("input", {
						type: "checkbox",
						checked: isDrugSelected(drug.key),
						class: "rounded",
						onChange: ($event) => toggleDrug(drug.key)
					}, null, 40, _hoisted_8$1), createBaseVNode("span", _hoisted_9, toDisplayString(drug.name), 1)]);
				}), 128))])]),
				editDrugs.value.length > 0 ? (openBlock(), createElementBlock("div", _hoisted_10, [_cache[2] || (_cache[2] = createBaseVNode("h3", { class: "text-sm font-medium text-gray-300 mb-2" }, "药品顺序", -1)), createBaseVNode("div", _hoisted_11, [(openBlock(true), createElementBlock(Fragment, null, renderList(editDrugs.value, (drugKey, idx) => {
					return openBlock(), createElementBlock("div", {
						key: drugKey,
						class: "flex items-center justify-between px-2 py-1 rounded bg-gray-700"
					}, [createBaseVNode("span", _hoisted_12, toDisplayString(unref(configStore).drugDictionary.find((d) => d.key === drugKey)?.name ?? drugKey), 1), createBaseVNode("div", _hoisted_13, [createBaseVNode("button", {
						disabled: idx === 0,
						class: "px-1.5 py-0.5 text-xs rounded bg-gray-600 text-gray-300 hover:bg-gray-500 disabled:opacity-30 disabled:cursor-not-allowed",
						onClick: ($event) => moveUp(idx)
					}, " ↑ ", 8, _hoisted_14), createBaseVNode("button", {
						disabled: idx === editDrugs.value.length - 1,
						class: "px-1.5 py-0.5 text-xs rounded bg-gray-600 text-gray-300 hover:bg-gray-500 disabled:opacity-30 disabled:cursor-not-allowed",
						onClick: ($event) => moveDown(idx)
					}, " ↓ ", 8, _hoisted_15)])]);
				}), 128))])])) : createCommentVNode("", true),
				createBaseVNode("div", { class: "flex justify-end gap-2 pt-2 border-t border-gray-700" }, [createBaseVNode("button", {
					class: "px-4 py-1.5 text-sm rounded bg-gray-600 text-gray-300 hover:bg-gray-500",
					onClick: handleCancel
				}, " 取消 "), createBaseVNode("button", {
					class: "px-4 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-500",
					onClick: handleSave
				}, " 保存 ")])
			])]);
		};
	}
});
//#endregion
//#region src/renderer/src/shared/components/LoadingSpinner.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1$1 = {
	class: "fixed inset-0 z-40 flex flex-col items-center justify-center",
	style: { "background": "#0d1117" }
};
var _hoisted_2$1 = {
	class: "text-sm",
	style: { "color": "#8b949e" }
};
//#endregion
//#region src/renderer/src/shared/components/LoadingSpinner.vue
var LoadingSpinner_default = /* @__PURE__ */ _plugin_vue_export_helper_default(/* @__PURE__ */ defineComponent({
	__name: "LoadingSpinner",
	props: { message: { default: "加载中..." } },
	setup(__props) {
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock("div", _hoisted_1$1, [_cache[0] || (_cache[0] = createBaseVNode("div", { class: "spinner mb-4" }, null, -1)), createBaseVNode("p", _hoisted_2$1, toDisplayString(__props.message), 1)]);
		};
	}
}), [["__scopeId", "data-v-bf3a5bcc"]]);
//#endregion
//#region src/renderer/src/features/room/LobbyPage.vue?vue&type=script&setup=true&lang.ts
var _hoisted_1 = {
	key: 1,
	class: "flex h-screen",
	style: { "background": "#0d1117" }
};
var _hoisted_2 = {
	class: "w-60 shrink-0 px-6 py-12 flex flex-col overflow-y-auto",
	style: { "background": "#0d1117" }
};
var _hoisted_3 = { class: "flex flex-col gap-1 mt-6" };
var _hoisted_4 = { class: "flex-1 flex flex-col items-center justify-center gap-4 p-8" };
var _hoisted_5 = {
	key: 0,
	class: "w-full max-w-xl rounded-lg p-5 flex items-center justify-between",
	style: {
		"background": "#1c2333",
		"border": "1px solid #58a6ff"
	}
};
var _hoisted_6 = {
	class: "text-sm font-medium",
	style: { "color": "#e6edf3" }
};
var _hoisted_7 = { style: {
	"color": "#58a6ff",
	"font-weight": "700"
} };
var _hoisted_8 = {
	class: "text-xs mt-1",
	style: { "color": "#8b949e" }
};
//#endregion
//#region src/renderer/src/features/room/LobbyPage.vue
var LobbyPage_default = /* @__PURE__ */ defineComponent({
	__name: "LobbyPage",
	setup(__props) {
		const authStore = useAuthStore();
		const configStore = useConfigStore();
		const roomStore = useRoomStore();
		const apiClient = useApi();
		const showCdkInput = ref(false);
		const showTemplateEditor = ref(false);
		const { isConnected, connect, disconnect, socket } = useWebSocket();
		const router = useRouter();
		const activeRoom = ref(null);
		async function checkActiveRoom() {
			try {
				const data = (await apiClient.get("/api/rooms/active")).data.data;
				if (data.hasActiveRoom) activeRoom.value = {
					roomId: data.roomId,
					hostUsername: data.hostUsername,
					memberCount: data.memberCount
				};
			} catch {}
		}
		async function rejoinRoom() {
			if (!activeRoom.value) return;
			const { roomId, hostUsername } = activeRoom.value;
			if (hostUsername === authStore.user?.username) roomStore.setCreatedRoom(roomId, "", hostUsername, [{
				userId: authStore.userId,
				username: authStore.user.username,
				isHost: true,
				isOnline: true
			}]);
			else roomStore.setJoinedRoom({
				roomId,
				hostUsername,
				members: [{
					userId: authStore.userId,
					username: authStore.user.username,
					isHost: false,
					isOnline: true
				}]
			});
			if (socket.value?.connected) socket.value.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId });
			router.replace("/battle");
		}
		function dismissActiveRoom() {
			activeRoom.value = null;
		}
		async function handleLogout() {
			disconnect();
			await authStore.clearAuth();
			router.replace("/login");
		}
		onMounted(() => {
			connect();
			configStore.fetchDictionary();
			if (authStore.isVip) configStore.fetchCloudTemplate();
			checkActiveRoom();
		});
		return (_ctx, _cache) => {
			return openBlock(), createElementBlock(Fragment, null, [!unref(isConnected) ? (openBlock(), createBlock(LoadingSpinner_default, {
				key: 0,
				message: "正在连接服务器..."
			})) : (openBlock(), createElementBlock("div", _hoisted_1, [createBaseVNode("aside", _hoisted_2, [
				createVNode(UserProfilePanel_default),
				createVNode(VipBanner_default, {
					class: "mt-4",
					onActivateClick: _cache[0] || (_cache[0] = ($event) => showCdkInput.value = true)
				}),
				!unref(authStore).isVip || unref(authStore).isVipExpired || showCdkInput.value ? (openBlock(), createBlock(CdkInput_default, {
					key: 0,
					class: "mt-3"
				})) : createCommentVNode("", true),
				createBaseVNode("nav", _hoisted_3, [
					createBaseVNode("button", {
						class: "w-full text-left text-[13px] py-2.5 px-3 rounded-md transition-colors",
						style: { "color": "#8b949e" },
						onMouseenter: _cache[1] || (_cache[1] = ($event) => {
							$event.currentTarget.style.backgroundColor = "#161b22";
							$event.currentTarget.style.color = "#e0e0e0";
						}),
						onMouseleave: _cache[2] || (_cache[2] = ($event) => {
							$event.currentTarget.style.backgroundColor = "";
							$event.currentTarget.style.color = "#8b949e";
						}),
						onClick: _cache[3] || (_cache[3] = ($event) => showTemplateEditor.value = true)
					}, " 药品模板配置 ", 32),
					createBaseVNode("button", {
						class: "w-full text-left text-[13px] py-2.5 px-3 rounded-md transition-colors",
						style: { "color": "#8b949e" },
						onMouseenter: _cache[4] || (_cache[4] = ($event) => {
							$event.currentTarget.style.backgroundColor = "#161b22";
							$event.currentTarget.style.color = "#e0e0e0";
						}),
						onMouseleave: _cache[5] || (_cache[5] = ($event) => {
							$event.currentTarget.style.backgroundColor = "";
							$event.currentTarget.style.color = "#8b949e";
						}),
						onClick: _cache[6] || (_cache[6] = ($event) => unref(router).push("/history"))
					}, " 历史记录 ", 32),
					createBaseVNode("button", {
						class: "w-full text-left text-[13px] py-2.5 px-3 rounded-md transition-colors",
						style: { "color": "#8b949e" },
						onMouseenter: _cache[7] || (_cache[7] = ($event) => {
							$event.currentTarget.style.backgroundColor = "#161b22";
							$event.currentTarget.style.color = "#e0e0e0";
						}),
						onMouseleave: _cache[8] || (_cache[8] = ($event) => {
							$event.currentTarget.style.backgroundColor = "";
							$event.currentTarget.style.color = "#8b949e";
						}),
						onClick: _cache[9] || (_cache[9] = ($event) => showCdkInput.value = !showCdkInput.value)
					}, " 激活卡密 ", 32),
					createBaseVNode("button", {
						class: "w-full text-left text-[13px] py-2.5 px-3 rounded-md transition-colors",
						style: { "color": "#8b949e" },
						onMouseenter: _cache[10] || (_cache[10] = ($event) => {
							$event.currentTarget.style.backgroundColor = "#161b22";
							$event.currentTarget.style.color = "#e0e0e0";
						}),
						onMouseleave: _cache[11] || (_cache[11] = ($event) => {
							$event.currentTarget.style.backgroundColor = "";
							$event.currentTarget.style.color = "#8b949e";
						}),
						onClick: handleLogout
					}, " 退出登录 ", 32)
				])
			]), createBaseVNode("main", _hoisted_4, [
				activeRoom.value ? (openBlock(), createElementBlock("div", _hoisted_5, [createBaseVNode("div", null, [createBaseVNode("p", _hoisted_6, [_cache[13] || (_cache[13] = createTextVNode(" 检测到进行中的房间 ", -1)), createBaseVNode("span", _hoisted_7, toDisplayString(activeRoom.value.roomId), 1)]), createBaseVNode("p", _hoisted_8, " 房主: " + toDisplayString(activeRoom.value.hostUsername) + " · " + toDisplayString(activeRoom.value.memberCount) + " 人在线 ", 1)]), createBaseVNode("div", { class: "flex items-center gap-2 shrink-0" }, [createBaseVNode("button", {
					class: "px-4 py-1.5 rounded-md text-sm font-medium text-white",
					style: { "background": "#238636" },
					onClick: rejoinRoom
				}, " 重新加入 "), createBaseVNode("button", {
					class: "px-3 py-1.5 rounded-md text-sm",
					style: {
						"color": "#8b949e",
						"border": "1px solid #30363d"
					},
					onClick: dismissActiveRoom
				}, " 忽略 ")])])) : createCommentVNode("", true),
				createVNode(JoinRoomCard_default),
				createVNode(CreateRoomCard_default)
			])])), showTemplateEditor.value ? (openBlock(), createBlock(DrugTemplateEditor_default, {
				key: 2,
				onClose: _cache[12] || (_cache[12] = ($event) => showTemplateEditor.value = false)
			})) : createCommentVNode("", true)], 64);
		};
	}
});
//#endregion
export { LobbyPage_default as default };
