// ---------- ---------- ---------- ---------- ----------
// import
// ---------- ---------- ---------- ---------- ----------

// hyperapp
import type { Dispatch, VNode } from "hyperapp"

// hyperapp-jsx-pragma
import h from "hyperapp-jsx-pragma"

// hyperapp-is
import { deleteKeys, getLocalState, setLocalState, effect_toast, withLoadingDialog, d, css } from "hyperapp-is"

// jsonItems
import type { JsonDirectoryData } from "./jsonItems"
import {
	JsonFile, JsonDirectory,
	utcToLocal, attributesToArray, attributesToString,
	sizeToString
} from "./jsonItems"

// utils
import {
	extractBaseName, openFolderDialog, createDirectoryTree,
	saveToFile, downloadFile, explorer
} from "./utils"

// ---------- ---------- ---------- ---------- ----------
// exports
// ---------- ---------- ---------- ---------- ----------

export type {
	RootDirectory,
	State
}

// ---------- ---------- ---------- ---------- ----------

export {
	effect_initialize,
	ToolBar, Finder, SearchResult
}

/* implementation */

// ---------- ---------- ---------- ---------- ----------
// RootDirectory
// ---------- ---------- ---------- ---------- ----------
/**
 * json ファイルへのパスなどを管理
 */
interface RootDirectory {
	name : string
	path?: string
	dir ?: JsonDirectory
}

// ---------- ---------- ---------- ---------- ----------
// State
// ---------- ---------- ---------- ---------- ----------
/**
 * ステート
 */
interface State {
	separator         : string
	rootDirectories   : RootDirectory[]
	selectedDirectory?: JsonDirectory

	searchText: string
	histories : string[]
	searchType: string // "path" or "fileName"

	filter?: {
		file     : boolean
		directory: boolean
		hide     : boolean
		system   : boolean
	}

	message: string
}

// ---------- ---------- ---------- ---------- ----------
// FinderLocalState
// ---------- ---------- ---------- ---------- ----------
/**
 * Finder ローカルステート
 */
interface FinderLocalState {
	current       ?: JsonDirectory | undefined
	navigatorLog  ?: JsonDirectory[]
	navigatorIndex?: number
	sortName      ?: string
}

// ---------- ---------- ---------- ---------- ----------
// SearchResultLocalState
// ---------- ---------- ---------- ---------- ----------
/**
 * SearchResult ローカルステート
 */
interface SearchResultLocalState {
	current    ?: JsonDirectory | undefined
	cacheRoot  ?: JsonDirectory | undefined
	searchCache?: Array<JsonFile | JsonDirectory>[]
	sortName   ?: string
}

// ---------- ---------- ---------- ---------- ----------
// hitTest
// ---------- ---------- ---------- ---------- ----------
/**
 * JsonFile | JsonDirectory ヒットテスト
 * keys: 先頭が "!" で始まる場合、排他的検索となる
 */
const hitTest = (
	item      : JsonFile | JsonDirectory,
	keys      : string[],
	searchType: string
): boolean => {
	if (keys.length === 0) return false

	// ファイルネームしか見ていない
	// searchType === "path" の場合は、パスを使用
	// const text = item.tag.nameLower
	const text = searchType === "path"
		? item.tag.pathLower
		: item.tag.nameLower

	return keys.every(key => key.startsWith("!")
		? !text.includes(key.slice(1))
		: text.includes(key)
	)
}

// ---------- ---------- ---------- ---------- ----------
// getSortFn
// ---------- ---------- ---------- ---------- ----------
/**
 * ソート比較関数の作成
 */

const cmpNatural = new Intl.Collator(undefined, {
	numeric    : true,
	sensitivity: "base"
}).compare // end cmpNatural

const fnStr = (
	selector: (val: JsonFile | JsonDirectory) => string,
	desc    : boolean
) => {
	return (a: JsonFile | JsonDirectory, b: JsonFile | JsonDirectory) => desc
		? cmpNatural(selector(b), selector(a))
		: cmpNatural(selector(a), selector(b))
} // end fnStr

const fnNum = (
	selector: (val: JsonFile | JsonDirectory) => number,
	desc    : boolean
) => {
	return (a: JsonFile | JsonDirectory, b: JsonFile | JsonDirectory) => desc
		? selector(b) - selector(a)
		: selector(a) - selector(b)
} // end fnNum

const getSortFn = (key: string | undefined) => {

	const desc = key?.startsWith("r_") ?? false

	// type + name 順
	const def = (a: JsonFile | JsonDirectory, b: JsonFile | JsonDirectory) => {
		const r = fnStr(val => val instanceof JsonFile ? "file" : "directory", desc)(a, b)
		return r === 0
			? fnStr(val => val.name, desc)(a, b)
			: r
	}

	const sortKey = desc ? key?.slice(2) : key

	switch (sortKey) {
		case "type"          : return fnStr(val => val instanceof JsonFile ? "file" : "directory", desc)
		case "name"          : return def
		case "extension"     : return fnStr(val => val instanceof JsonFile ? val.extension : "", desc)
		case "attributes"    : return fnNum(val => val.attributes, desc)
		case "size"          : return fnNum(val => val instanceof JsonFile ? val.size : 0, desc)
		case "creationTime"  : return fnStr(val => val.creationTimeUtc, desc)
		case "lastAccessTime": return fnStr(val => val.lastAccessTimeUtc, desc)
		case "lastWriteTime" : return fnStr(val => val.lastWriteTimeUtc, desc)
	}

	return def
} // end getSortFn

// ---------- ---------- ---------- ---------- ----------
// action_setDefaultIcon
// ---------- ---------- ---------- ---------- ----------
/**
 * アイコン取得失敗時にデフォルトアイコンを設定
 */
const action_setDefaultIcon = (state: State, payload: {
	e   : Event
	item: JsonFile | JsonDirectory
}) => {
	const { e, item } = payload

	const img = e.currentTarget as HTMLImageElement
	if (!img) return state

	img.src = item instanceof JsonFile
		? "./img/file.svg"
		: "./img/folder.svg"

	return state
}

// ---------- ---------- ---------- ---------- ----------
// getThumbnail
// ---------- ---------- ---------- ---------- ----------
/**
 * サムネイルの読み込み
 */
const getThumbnail = async (state: State, item: JsonFile | JsonDirectory): Promise<void> => {
	if (item.tag.thumbnail !== undefined) return
	if (item.tag.thumbnailLoading) return

	item.tag.thumbnailLoading = true

	const path = item.getFullPath(state.separator)

	const data = new FormData()

	data.append("path", path)

	let url = ""

	try {

		const res = await fetch("./api/loadFromFile", {
			method: "POST",
			body  : data
		})
		if (!res.ok) throw new Error("error: getThumbnail")

		url = URL.createObjectURL(await res.blob())

		const img = new Image()

		await new Promise<void>((resolve, reject) => {
			img.onload = () => resolve()
			img.onerror = () => reject()
			img.src = url
		})
		item.tag.thumbnail = url

	} catch {
		URL.revokeObjectURL(url)
		item.tag.thumbnail = null

	} finally {
		item.tag.thumbnailLoading = false
	}
}

// ---------- ---------- ---------- ---------- ----------
// effect_initialize
// ---------- ---------- ---------- ---------- ----------
/**
 * 初期化処理
 *
 * - セパレータ文字の取得
 * - ルートディレクトリファイルの取得
 */
const effect_initialize = async (dispatch: Dispatch<State>) => {

	// get separator
	const separator = await fetch("/api/getSeparator", {
		method: "POST"
	}).then(data => data.text())

	// get files
	const getFiles = async (rootPath: string): Promise<readonly JsonFile[]> => {
		const data = new FormData()

		data.append("path", rootPath)

		const json: JsonDirectoryData = await fetch("/api/createDirectoryTree", {
			method: "POST",
			body  : data
		}).then(data => {
			if (!data.ok) throw new Error("error: getFiles")
			return data.json()
		})

		const dir = new JsonDirectory(null, extractBaseName(rootPath, separator), json)

		return dir.files
	}

	// create rootDirectories
	const rootDirectories: RootDirectory[] = [
		{ name: "ルート選択"},
		...(await getFiles("./json").catch(() => [])).map(f => ({
			name: f.name,
			path: f.getFullPath(separator)
		}))
	]

	// dispatch
	dispatch((state: State) => [
	{
		...state,
		separator,
		rootDirectories,
		message: ""
	},
		effect_toast<State>({
			keyNames: ["message"],
			value   : "ready"
		})
	])
}

// ---------- ---------- ---------- ---------- ----------
// ToolBar
// ---------- ---------- ---------- ---------- ----------
/**
 * ToolBar コンポーネント
 *
 * @param {string} idFinder - Finder コンポーネントの ID
 */
const ToolBar = (
	props: {
		state   : State
		idFinder: string
		[key: string]: any
	}
): VNode<State> => {
	const { state, idFinder } = props

	// ---------- ---------- ----------
	// action_changeSelect
	// ---------- ---------- ----------
	/**
	 * selectedDirectory の変更
	 */
	const action_changeSelect = (state: State, e: Event) => {
		const element = e.target as HTMLSelectElement
		if (!element) return state

		const obj = state.rootDirectories[element.selectedIndex]

		// path がない場合はタイトル
		if (!obj || !obj.path) {
			return setLocalState({
				...state,
				selectedDirectory : undefined,
				message           : ""
			}, idFinder, {
				current       : undefined,
				navigatorLog  : [],
				navigatorIndex: - 1
			})
		}

		// JsonDirectory オブジェクトがある場合は、ステートへ設定
		if (obj.dir) {
			return setLocalState({
				...state,
				selectedDirectory: obj.dir,
				message          : ""
			}, idFinder, {
				current       : obj.dir,
				navigatorLog  : [obj.dir],
				navigatorIndex: 0
			})
		}

		// JsonDirectory オブジェクトがない場合は、ファイルから読み込んで作成
		const path: string = obj.path

		return [{
			...state,
			message: "change select..."
		}, (dispatch: Dispatch<State>) => {
			withLoadingDialog(async () => {
				const data = new FormData()

				data.append("path", path)

				const json: JsonDirectoryData = await fetch("/api/loadFromFile", {
					method: "POST",
					body  : data
				}).then(data => {
					if (!data.ok) throw new Error("error: changeSelect")
					return data.json()
				})

				dispatch((state: State) => {
					const dir = new JsonDirectory(null, obj.name, json)

					return setLocalState({
						...state,
						rootDirectories: state.rootDirectories.map(item => item.path === path
							? { ...item, dir }
							: item
						),
						selectedDirectory: dir,
						message: ""
					}, idFinder, {
						current       : dir,
						navigatorLog  : [dir],
						navigatorIndex: 0
					})
				})
			}, {
				id: "loadingDialog"
			}).catch(err => {
				dispatch((state: State) => [{ ...state, message: "" }, effect_toast({
					keyNames: ["message"],
					value   : `error: ${ err.message }`
				})])
			})
		}]
	} // end action_changeSelect

	// ---------- ---------- ----------
	// action_inputText
	// ---------- ---------- ----------
	/**
	 * 入力テキストをステートへ設定
	 */
	const action_inputText = (state: State, e: Event) => {
		const element = e.currentTarget as HTMLInputElement
		if (!element) return state

		return {
			...state,
			searchText: element.value
		}
	} // end action_inputText

	// ---------- ---------- ----------
	// action_changeText
	// ---------- ---------- ----------
	/**
	 * 入力テキストが確定した場合、検索履歴に登録
	 */
	const action_changeText = (state: State) => {
		return {
			...state,
			histories: state.histories.includes(state.searchText)
				? state.histories
				: state.histories.concat(state.searchText).sort()
		}
	} // end action_changeText

	// ---------- ---------- ----------
	// action_clearText
	// ---------- ---------- ----------
	/**
	 * 入力テキストと検索履歴の初期化
	 */
	const action_clearText = (state: State) => {
		return {
			...state,
			searchText: "",
			histories : []
		}
	} // end action_clearText

	// ---------- ---------- ----------
	// action_addRootDirectory
	// ---------- ---------- ----------
	/**
	 * ルートディレクトリの追加作成
	 */
	const action_addRootDirectory = (state: State, e: MouseEvent) => {
		return [{
			...state,
			message: "add root directory..."
		}, async (dispatch: Dispatch<State>) => {

			// shift が押されたときはクリップボードをパスとして取得
			const path = (e.shiftKey
				? await navigator.clipboard.readText()
				: await openFolderDialog("Create Directory Tree", "")
			).trim()

			if (path === "") {
				dispatch((state: State) => ({ ...state, message: "" }))
				return
			}

			withLoadingDialog(async () => {
				// createDirectoryTree
				const json = await createDirectoryTree(path)

				// saveTofile
				let name = extractBaseName(path, state.separator)
				if (name.endsWith(":")) name = name.slice(0, -1)
				const saveFilePath = "./json/" + name

				await saveToFile(JSON.stringify(json), saveFilePath)

				const rootDirectories = state.rootDirectories
					.filter(item => item.name !== name)
					.concat({
						name: name,
						path: saveFilePath
					})

				// add rootDirectories
				dispatch((state: State) => [
				{
					...state,
					rootDirectories,
					message: ""
				},
					effect_toast<State>({
						keyNames: ["message"],
						value   : `complete add directory: ${ name }`
					})
				])
			}, {
				id: "loadingDialog"
			}).catch(err => {
				dispatch((state: State) => [{ ...state, message: "" }, effect_toast({
					keyNames: ["message"],
					value   : `error: ${ err.message }`
				})])
			})
		}]
	} // end action_addRootDirectory

	// ---------- ---------- ----------
	// vnode
	// ---------- ---------- ----------

	return (<div { ...deleteKeys(props, "state") }
		class = "flex"
	>
		<select
			onchange = { action_changeSelect }
		>{
			state.rootDirectories.map(item => (<option
				value = { item.name }
			>{ item.name }</option>))
		}</select>

		<input
			type        = "text"
			placeholder = "search keys"
			list        = "histories"
			value       = { state.searchText }
			oninput     = { action_inputText }
			onchange    = { action_changeText }
		/>
		<datalist id = "histories">{
			state.histories.map(item => (<option
				value = { item }
			>{
				item
			}</option>))
		}</datalist>
		<button
			type    = "button"
			title   = "clear text, clear histories"
			onclick = { action_clearText }
		>
			<img src = "./img/delete.svg" />
		</button>

		<div class = "flexGrow" />

		<button
			type    = "button"
			title   = "add root directory [shift + click = clipboard]"
			onclick = { action_addRootDirectory }
		>
			<img src = "./img/addFolder.svg" />
		</button>
	</div>)
}

// ---------- ---------- ---------- ---------- ----------
// Finder
// ---------- ---------- ---------- ---------- ----------
/**
 * Finder コンポーネント
 *
 * @param {string} idSearchResult コンポーネントの ID
 */
const Finder = (
	props: {
		state         : State
		id            : string
		idSearchResult: string
		[key: string]: any
	}
): VNode<State> | null => {
	const { state, id, idSearchResult } = props

	// localState
	const localState = getLocalState<State, FinderLocalState>(state, id, {
		current       : state.selectedDirectory,
		navigatorLog  : [] as JsonDirectory[],
		navigatorIndex: 0
	})

	// hitTest
	const keys = state.searchText
		.normalize()
		.toLowerCase()
		.replace(/[ 　]+/g, " ")
		.trim()
		.split(" ")
		.filter(Boolean)

	// parentDirectories
	const parentDirectories: JsonDirectory[] = localState.current
		? localState.current.getParentDirectories().concat(localState.current)
		: []

	// items
	// 検索キーにヒットしているかどうか、tag に保存
	// checkFile, checkDirectory, checkHide, checkSystem をフィルタ
	const items = [
		...(localState.current?.files ?? []),
		...(localState.current?.directories ?? [])
	].map(item => {
		item.tag = {
			...item.tag,
			hit: hitTest(item, keys, state.searchType)
		}
		return item
	}).filter(item => {
		if (item instanceof JsonFile && !state.filter?.file) return false
		if (item instanceof JsonDirectory && !state.filter?.directory) return false
		if ((item.attributes & 2) && !state.filter?.hide) return false
		if ((item.attributes & 4) && !state.filter?.system) return false
		return true
	})

	// ソートマークの作成
	const getSortMark = (key: string) => {
		if (localState.sortName === key) return "▲"
		if (localState.sortName === `r_${ key }`) return "▼"
		return ""
	} // end getSortMark

	// ソート
	items.sort(getSortFn(localState.sortName))

	// ---------- ---------- ----------
	// action_setDirectory
	// ---------- ---------- ----------
	/**
	 * ディレクトリを変更する
	 * 変更履歴をとっているため、ディレクトリの変更は必ずこのアクションを経由すること
	 */
	const action_setDirectory = (state: State, dir: JsonDirectory | null) => {
		if (!dir) return state

		const { current, navigatorLog, navigatorIndex } = getLocalState(state, id, {
			current       : state.selectedDirectory,
			navigatorLog  : [] as JsonDirectory[],
			navigatorIndex: -1
		})
		if (current === dir) return state

		const log = navigatorLog.slice(0, navigatorIndex + 1).concat(dir)

		return setLocalState(state, id, {
			current       : dir,
			navigatorLog  : log,
			navigatorIndex: log.length - 1
		})
	} // action_setDirectory

	// ---------- ---------- ----------
	// action_setSearchRoot
	// ---------- ---------- ----------
	/**
	 * SearchResult カレントディレクトリを変更する
	 */
	const action_setSearchRoot = (state: State) => {
		const { current } = getLocalState(state, id, {
			current: state.selectedDirectory
		})
		if (!current) return state

		// searchResult の current を変更する
		return setLocalState(state, idSearchResult, { current })
	} // end action_setSearchRoot

	// ---------- ---------- ----------
	// action_openFolder
	// ---------- ---------- ----------
	/**
	 * エクスプローラーでフォルダを開く
	 */
	const action_openFolder = (state: State, dir: JsonDirectory) => {
		explorer(dir.getFullPath(state.separator))
		return state
	} // end action_openFolder

	// ---------- ---------- ----------
	// action_goBack
	// ---------- ---------- ----------
	/**
	 * ディレクトリを一つ前の履歴に変更する
	 */
	const action_goBack = (state: State) => {
		const { navigatorLog, navigatorIndex } = getLocalState(state, id, {
			navigatorLog  : [] as JsonDirectory[],
			navigatorIndex: -1
		})
		if (navigatorIndex < 1) return state

		return setLocalState(state, id, {
			current       : navigatorLog[navigatorIndex - 1],
			navigatorIndex: navigatorIndex - 1
		})
	} // end action_goBack

	// ---------- ---------- ----------
	// action_goForward
	// ---------- ---------- ----------
	/**
	 * ディレクトリを一つ先の履歴に変更する
	 */
	const action_goForward = (state: State) => {
		const { navigatorLog, navigatorIndex } = getLocalState(state,id, {
			navigatorLog  : [] as JsonDirectory[],
			navigatorIndex: -1
		})
		if (navigatorIndex >= navigatorLog.length - 1) return state

		return setLocalState(state, id, {
			current       : navigatorLog[navigatorIndex + 1],
			navigatorIndex: navigatorIndex + 1
		})
	} // end action_goForward

	// ---------- ---------- ----------
	// action_checkFile
	// ---------- ---------- ----------
	/**
	 * フィルタの選択
	 * - ファイル表示の有無
	 */
	const action_checkFile = (state: State) => {
		const checkFile = state.filter?.file ?? true
		return {
			...state,
			filter: {
				...state.filter,
				file: !checkFile
			}
		}
	} // end action_checkFile

	// ---------- ---------- ----------
	// action_checkDirectory
	// ---------- ---------- ----------
	/**
	 * フィルタの選択
	 * - ディレクトリ表示の有無
	 */
	const action_checkDirectory = (state: State) => {
		const checkDirectory = state.filter?.directory ?? true
		return {
			...state,
			filter: {
				...state.filter,
				directory: !checkDirectory
			}
		}
	} // end action_checkDirectory

	// ---------- ---------- ----------
	// action_checkHide
	// ---------- ---------- ----------
	/**
	 * フィルタの選択
	 * - 隠しファイル表示の有無
	 */
	const action_checkHide = (state: State) => {
		const checkHide = state.filter?.hide ?? false
		return {
			...state,
			filter: {
				...state.filter,
				hide: !checkHide
			}
		}
	} // end action_checkHide

	// ---------- ---------- ----------
	// action_checkSystem
	// ---------- ---------- ----------
	/**
	 * フィルタの選択
	 * - システムファイル表示の有無
	 */
	const action_checkSystem = (state: State) => {
		const checkSystem = state.filter?.system ?? false
		return {
			...state,
			filter: {
				...state.filter,
				system: !checkSystem
			}
		}
	} // end action_checkSystem

	// ---------- ---------- ----------
	// action_rebuild
	// ---------- ---------- ----------
	/**
	 * ルートファイルの更新
	 */
	const action_rebuild = (state: State) => {
		const { current } = getLocalState(state, id, {
			current: state.selectedDirectory as JsonDirectory
		})
		if (!current) return state

		const path = current.getFullPath(state.separator)
		const json = current.toObject()

		return [{
			...state,
			message: "rebuild..."
		}, (dispatch: Dispatch<State>) => {
			withLoadingDialog(async () => {
				const data = new FormData()

				data.append("path", path)
				data.append("json", JSON.stringify(json))

				const res = await fetch("/api/createDirectoryTreeDiff", {
					method: "POST",
					body  : data
				})
				if (!res.ok) throw new Error("error: rebuild")

				current.rebuild(await res.json())

				await saveToFile(
					JSON.stringify(current.root.toObject()),
					"./json/" + current.root.name,
				)

				dispatch((state: State) => [
					setLocalState(
						{ ...state, message: "" },
						idSearchResult,
						{ cacheRoot: undefined }
					),
					effect_toast<State>({
						keyNames: ["message"],
						value   : `complete rebuild: ${ current.name }`
					})
				])
			}, {
				id: "loadingDialog"
			}).catch(err => {
				dispatch((state: State) => [{ ...state, message: "" }, effect_toast({
					keyNames: ["message"],
					value   : `error: ${ err.message }`
				})])
			})
		}]
	} // end action_rebuild

	// ---------- ---------- ----------
	// action_setSort
	// ---------- ---------- ----------
	/**
	 * ソートタイプの変更
	 */
	const action_setSort = (state: State, key: string) => {
		const { sortName } = getLocalState(state, id, {
			sortName: undefined
		})

		return setLocalState(state, id, {
			sortName: sortName === key ? `r_${ key }` : key
		})
	} // end_setSort

	// ---------- ---------- ----------
	// action_itemClick
	// ---------- ---------- ----------
	/**
	 * アイテムをクリックした時の処理
	 * - JsonFile: ダウンロード
	 * - JsonDirectory: ディレクトリの変更
	 */
	const action_itemClick = (state: State, item: JsonFile | JsonDirectory) => {
		if (item instanceof JsonDirectory) {
			return action_setDirectory(state, item)
		}

		downloadFile(item.getFullPath(state.separator))

		return state
	} // end action_itemClick

	// ---------- ---------- ----------
	// vnode
	// ---------- ---------- ----------

	const vnode = (<div { ...deleteKeys(props, "state", "idSearchResult") }
		class = "flexGrow flexColumn overflowHidden"
	>
		<header class = "grid1">
			<ol>{
				parentDirectories.map(parent => <li>
					<a
						title   = { parent.getFullPath(state.separator) }
						onclick = { [action_setDirectory, parent] }
					>{
						parent.path
							? extractBaseName(parent.path, state.separator)
							: parent.name
					}</a>
				</li>)
			}</ol>

			<div class = "flex">
				<button
					type    = "button"
					title   = "set search root directory"
					onclick = { action_setSearchRoot }
				><img src = "./img/moveLeft.svg" /></button>
				<button
					type    = "button"
					title   = "open folder"
					onclick = { [action_openFolder, localState.current] }
				><img src = "./img/openFolder.svg" /></button>
				<button
					type    = "button"
					title   = "go home"
					onclick = { [action_setDirectory, state.selectedDirectory] }
				><img src = "./img/home.svg" /></button>
				<button
					type    = "button"
					title   = "go parent"
					onclick = { [action_setDirectory, localState.current?.parent] }
				><img src = "./img/up.svg" /></button>
				<button
					type    = "button"
					title   = "go back"
					onclick = { action_goBack }
				><img src = "./img/back.svg" /></button>
				<button
					type    = "button"
					title   = "go forward"
					onclick = { action_goForward }
				><img src = "./img/forward.svg" /></button>
				<button
					type    = "button"
					title   = "check file"
					class   = { state.filter?.file ? "" : "hide" }
					onclick = { action_checkFile }
				><img src = "./img/file.svg" /></button>
				<button
					type    = "button"
					title   = "check folder"
					class   = { state.filter?.directory ? "" : "hide" }
					onclick = { action_checkDirectory }
				><img src = "./img/folder.svg" /></button>
				<button
				      type    = "button"
				      title   = "hide"
				      class   = { state.filter?.hide ? "" : "hide" }
				      onclick = { action_checkHide }
				><img src = "./img/hide.svg" /></button>
				<button
				      type    = "button"
				      title   = "system"
				      class   = { state.filter?.system ? "" : "hide" }
				      onclick = { action_checkSystem }
				><img src     = "./img/system.svg" /></button>
				<div class = "flexGrow" />
				<button
					type    = "button"
					title   = "update this folder"
					onclick = { action_rebuild }
				><img src = "./img/update.svg" /></button>
			</div>
		</header>

		<div class = "flexGrow overflowAuto">
			<table>
				<thead>
					<tr>
						<th
							onclick = { [action_setSort, "type"] }
						>
							<span>{ getSortMark("type") }</span>
						</th>

						<th
							onclick = { [action_setSort, "name"] }
						>
							<span>名前</span>
							<span>{ getSortMark("name") }</span>
						</th>

						<th
							onclick = { [action_setSort, "extension"] }
						>
							<span>種類</span>
							<span>{ getSortMark("extension") }</span>
						</th>

						<th
							onclick = { [action_setSort, "attributes"] }
						>
							<span>属性</span>
							<span>{ getSortMark("attributes") }</span>
						</th>

						<th
							onclick = { [action_setSort, "size"] }
						>
							<span>サイズ</span>
							<span>{ getSortMark("size") }</span>
						</th>

						<th
							onclick = { [action_setSort, "lastWriteTime"] }
						>
							<span>最終更新日時</span>
							<span>{ getSortMark("lastWriteTime") }</span>
						</th>
					</tr>
				</thead>
				<tbody>{
					items.map(item => (<tr
						class = { item.tag.hit ? "hit" : "" }
					>
						<td>
							<img
								src = {
									`./api/getIcon?path=${
										encodeURIComponent(item.getFullPath(state.separator))
									}&size=Big`
								}
								onerror = {
									(state: State, e: Event) => action_setDefaultIcon(state, { e, item })
								}
							/>
						</td>
						<td>
							<a
								title = { item.getFullPath(state.separator) }
								onclick = { [action_itemClick, item] }
							>{ item.name }</a>
							<span class = "itemCount">{
								item instanceof JsonDirectory
									? ` (${ item.files.length + item.directories.length})`
									: ""
							}</span>
						</td>
						<td>{ item instanceof JsonFile ? item.extension : "" }</td>
						<td
							title = { attributesToArray(item.attributes).join(", ") }
						>{ attributesToString(item.attributes) }</td>
						<td>{
							item instanceof JsonFile
								? sizeToString(item.size)
								: ""
						}</td>
						<td>{ utcToLocal(item.lastWriteTimeUtc) }</td>
					</tr>))
				}</tbody>
			</table>
		</div>
	</div>)

	return state.selectedDirectory ? vnode : null
}

// ---------- ---------- ---------- ---------- ----------
// SearchResult
// ---------- ---------- ---------- ---------- ----------
/**
 * SearchResult コンポーネント
 *
 * @param {string} idFinder - Finder コンポーネントの ID
 */
const SearchResult = (
	props: {
		state   : State
		id      : string
		idFinder: string
		[key: string]: any
	}
): VNode<State> | null => {
	const TARGET_COUNT    = 50
	const THUMBNAIL_COUNT = 300
	const MAX_COUNT       = 5000
	const BATCH_SIZE      = 10

	const { state, id, idFinder } = props

	// localState
	const localState = getLocalState<State, SearchResultLocalState>(state, id, {
		current    : state.selectedDirectory,
		searchCache: [],       // Array<JsonFile | JsonDirectory>[],
		cacheRoot  : undefined // JsonDirectory | undefined
	})

	// set current
	if (localState.current?.root !== state.selectedDirectory) {
		localState.current = state.selectedDirectory
	}

	// create searchCache
	if (localState.current !== localState.cacheRoot) {
		localState.searchCache = localState.current?.createSearchCache() ?? []
		localState.cacheRoot   = localState.current
	}

	const { current, searchCache } = localState

	// hitTest
	const keys = state.searchText
		.normalize()
		.toLowerCase()
		.replace(/[ 　]+/g, " ")
		.trim()
		.split(" ")
		.filter(Boolean)

	// getItems
	const getItems = (): Array<JsonFile | JsonDirectory> => {
		if (!searchCache) return []

		const result: Array<JsonFile | JsonDirectory> = []

		for (let i = 0; i < searchCache.length; i++) {
			for (const item of searchCache[i] ?? []) {
				if (item instanceof JsonFile && !state.filter?.file) continue
				if (item instanceof JsonDirectory && !state.filter?.directory) continue
				if ((item.attributes & 2) && !state.filter?.hide) continue
				if ((item.attributes & 4) && !state.filter?.system) continue
				if (!hitTest(item, keys, state.searchType)) continue

				result.push(item)

				if (result.length >= MAX_COUNT) return result
			}
			if (result.length >= TARGET_COUNT) break
		}

		return result
	}

	const items = getItems().sort(getSortFn(localState.sortName))
	const viewItems = items.slice(0, TARGET_COUNT)

	// parentDirectories
	const parentDirectories: JsonDirectory[] = current
		? current.getParentDirectories().concat(current)
		: []

	// ---------- ---------- ----------
	// action_setDirectory
	// ---------- ---------- ----------
	/**
	 * 検索ルートディレクトリの設定
	 */
	const action_setDirectory = (state: State, dir: JsonDirectory | undefined) => {
		if (!dir) return state

		return setLocalState(state, id, {
			current: dir
		})
	} // end action_setDirectory

	// ---------- ---------- ----------
	// action_setSort
	// ---------- ---------- ----------
	/**
	 * ソートタイプの変更
	 */
	const action_setSort = (state: State, key: string) => {
		const { sortName } = getLocalState(state, id, {
			sortName: undefined
		})

		return setLocalState(state, id, {
			sortName: sortName === key ? `r_${ key }` : key
		})
	} // end action_setSort

	// ---------- ---------- ----------
	// action_toggle
	// ---------- ---------- ----------
	/**
	 * details 開閉のアクション
	 */

	const thumbnailExtensions = new Set([
		".jpg", ".jpeg",
		".png",
		".gif",
		".webp",
		".avif",
		".svg",
		".ico",
		".apng",
		".tif", ".tiff",
		".bmp"
	])

	const action_toggle = (state: State, item: JsonFile | JsonDirectory) => {
		if (
			item.tag.thumbnail !== undefined ||
			item.tag.thumbnailLoading
		) return state

		if (
			item instanceof JsonDirectory ||
			!thumbnailExtensions.has(item.extension?.toLowerCase() ?? "")
		) {
			item.tag.thumbnail = null
			return state
		}

		return [state, async (dispatch: Dispatch<State>) => {
			await getThumbnail(state, item)
			dispatch((state: State) => ({ ...state }))
		}]
	} // end action_toggle

	// ---------- ---------- ----------
	// action_toggleExpand
	// ---------- ---------- ----------
	/**
	 * 詳細パネルの開閉
	 */
	const action_toggleExpand = (state: State) => {
		const details = Array.from(
			document.querySelectorAll<HTMLDetailsElement>(`#${ id } .searchItem details`)
		)

		const opened = details.some(d => d.open)
		details.forEach(d => d.open = !opened)

		return state
	} // end action_toggleExpand

	// ---------- ---------- ----------
	// action_thumbnailView
	// ---------- ---------- ----------
	/**
	 * サムネイルだけを集めてタイル形式のダイアログを表示する
	 */
	const action_thumbnailView = (state: State, items: Array<JsonFile | JsonDirectory>) => {

		// dom tree
		const header = d(null, "header", {}, "loading...")
		const ul     = d(null, "ul")
		const dialog = d(document.body, "dialog", {},
			header,
			ul
		) as HTMLDialogElement

		// css
		css(dialog, {
			margin         : "auto auto",
			padding        : "1rem",
			borderRadius   : "1rem",
			backgroundColor: "whitesmoke"
		})
		css(header, {
			position: "sticky",
			top     : "0"
		})
		css(ul, {
			display            : "grid",
			gap                : "1rem",
			gridTemplateColumns: "repeat(auto-fit, minmax(256px, 1fr))",
			margin             : "0",
			padding            : "0",
			maxWidth           : "90vw",
			listStyle          : "none"
		})

		// event
		dialog.addEventListener("close", () => {
			dialog.remove()
		})

		// dialog.open
		dialog.showModal()

		// dispatch
		return [state, async () => {

			// 画像ファイルだけ抽出
			const imageItems = items.filter(item => {
				if (item instanceof JsonDirectory) return false
				return thumbnailExtensions.has(item.extension?.toLowerCase() ?? "")
			})

			// 変換候補から、段階的に getThumbnail を行う
			let success = 0

			for (let i = 0; i < imageItems.length; i += BATCH_SIZE) {
				if (!dialog.open) break

				// 対象範囲の抽出
				const buffer = imageItems.slice(i, i + BATCH_SIZE)

				// サムネイル作成
				await Promise.allSettled(
					buffer.map(item => getThumbnail(state, item))
				)

				// サムネイル作成に成功したものだけを抽出
				const thumbnailItems = buffer.filter(item => item.tag.thumbnail)

				// 抽出数の保存
				success += thumbnailItems.length

				// create li
				thumbnailItems.forEach(item => {

					// dom tree
					const img = d(null, "img", { src: item.tag.thumbnail })
					const btn = d(null, "button", {
						type : "button",
						title: "open folder"
					}, d(null, "img", { src: "./img/openFolder.svg"}))
					const li  = d(ul, "li", { title: item.name }, img, btn)

					// css
					css(li, {
						position: "relative",
						width   : "256px",
						height  : "256px",
						border  : "2px transparent solid",
						cursor  : "pointer"
					})
					css(img, {
						width    : "100%",
						height   : "100%",
						objectFit: "cover"
					})
					css(btn, {
						position: "absolute",
						margin  : "0.25rem",
						top     : "0",
						left    : "0",
						cursor  : "pointer",
						opacity : "0"
					})

					// event: li.mouseenter
					li.addEventListener("mouseenter", () => {
						css(img, {
							border   : "2px olive solid",
							boxShadow: "2px 2px 2px olive"
						})
						css(btn, {
							opacity: "1"
						})
					})
					// event: li.mouseleave
					li.addEventListener("mouseleave", () => {
						css(img, {
							border   : "2px transparent solid",
							boxShadow: "none"
						})
						css(btn, {
							opacity: "0"
						})
					})
					// event: li.click
					li.addEventListener("click", () => {
						explorer(item.getFullPath(state.separator)) // test
					})
					// event: btn.click
					btn.addEventListener("click", (e: MouseEvent) => {
						e.stopPropagation()
						explorer(item.getFullPath(state.separator), true)
					})
				}) // end create li

				// 抽出数がターゲット数を超えた場合には終了
				if (success > THUMBNAIL_COUNT) break
			}

			// comment
			header.textContent = `hit ${ Math.min(success, THUMBNAIL_COUNT) }${ success > THUMBNAIL_COUNT ? "+" : ""} images`
		}]
	}

	// ---------- ---------- ----------
	// action_openFolder
	// ---------- ---------- ----------
	/**
	 * エクスプローラーでフォルダを開く
	 */
	const action_openFolder = (state: State, item: JsonFile | JsonDirectory) => {
		const dir = item instanceof JsonFile ? item.parent : item
		if (!dir) return state
		explorer(dir.getFullPath(state.separator))
		return state
	} // end action_openFolder

	// ---------- ---------- ----------
	// action_setFinder
	// ---------- ---------- ----------
	/**
	 * Finder コンポーネントのカレントディレクトリを設定する
	 */
	const action_setFinder = (state: State, item: JsonFile | JsonDirectory) => {
		const dir = item instanceof JsonFile ? item.parent : item
		if (!dir) return state

		return setLocalState(state, idFinder, { current: dir })
	} // end action_setFinder

	// ---------- ---------- ----------
	// vnode
	// ---------- ---------- ----------

	const vnode = (<div { ...deleteKeys(props, "state", "idFinder") }
		class = "flexGrow flexColumn overflowHidden"
	>
		<header>
			<div
				class = "flex"
			>
				<button
					type    = "button"
					title   = "set root directory"
					onclick = { [action_setDirectory, state.selectedDirectory] }
				><img src = "./img/home.svg" /></button>

				<button
					type    = "button"
					title   = "sort name"
					onclick = { [action_setSort, "name"] }
				><img src = "./img/sortName.svg" /></button>

				<button
					type    = "button"
					title   = "sort creation time"
					onclick = { [action_setSort, "creationTime"] }
				><img src = "./img/creationTime.svg" /></button>

				<button
					type    = "button"
					title   = "sort last access time"
					onclick = { [action_setSort, "lastAccessTime"] }
				><img src = "./img/lastAccessTime.svg" /></button>

				<button
					type    = "button"
					title   = "sort last write time"
					onclick = { [action_setSort, "lastWriteTime"] }
				><img src = "./img/lastWriteTime.svg" /></button>

				<button
					type    = "button"
					title   = "toggle expand"
					onclick = { action_toggleExpand }
				><img src = "./img/toggleExpand.svg" /></button>

				<div
					class = "flexGrow"
				>{
					items.length >= TARGET_COUNT
						? `hit 50+ items`
						: `hit ${ items.length } items`
				}</div>

				<button
					type    = "button"
					title   = "thumbnail view"
					onclick = { [action_thumbnailView, items] }
				><img src = "./img/images.svg" /></button>
			</div>

			<ol>{
				parentDirectories.map(parent => (<li
				>
					<a
						title   = { parent.getFullPath(state.separator) }
						onclick = { [action_setDirectory, parent] }
					>{
						parent.path
							? extractBaseName(parent.path, state.separator)
							: parent.name
					}</a>
				</li>))
			}</ol>
		</header>

		<div
			class = "flexGrow overflowAuto"
		>
			<ul
				class = "overflowHidden"
			>{
				viewItems.map(item => (<li
					class = "searchItem overflowHidden"
				>
					<details
						ontoggle = { [action_toggle, item] }
					>
						<summary class = "grid1">
							<ol>{
								item.getParentDirectories().map(parent => (<li>{
									parent.path
										? extractBaseName(parent.path, state.separator)
										: parent.name
								}</li>))
							}</ol>

							<div class = "flex">
								<img
									src = {
										`./api/getIcon?path=${
											encodeURIComponent(item.getFullPath(state.separator))
										}&size=Big`
									}
									onerror = {
										(state: State, e: Event) => action_setDefaultIcon(state, { e, item })
									}
								/>
								<div>{ item.name }</div>
							</div>
						</summary>

						<div class = "flex">
							<button
								type    = "button"
								title   = "open folder"
								onclick = { [action_openFolder, item] }
							><img src = "./img/openFolder.svg" /></button>

							<div class = "flexGrow" />

							<button
								type    = "button"
								title   = "set finder current directory"
								onclick = { [action_setFinder, item] }
							><img src = "./img/moveRight.svg" /></button>
						</div>
						<dt
							class = "grid2"
						>
							<dt>depth</dt><dd>{ item.getParentDirectories().length }</dd>
							<dt>extension</dt><dd>{ item instanceof JsonFile ? item.extension : "-" }</dd>
							<dt>size</dt><dd>{ item instanceof JsonFile ? item.size : "-" }</dd>
							<dt>creation time</dt><dd>{ utcToLocal(item.creationTimeUtc) }</dd>
							<dt>last access time</dt><dd>{ utcToLocal(item.lastAccessTimeUtc) }</dd>
							<dt>last write time</dt><dd>{ utcToLocal(item.lastWriteTimeUtc) }</dd>
						</dt>
						<div>{
							item.tag.thumbnail
								? <img src = { item.tag.thumbnail } />
								: null
						}</div>
					</details>
				</li>))
			}</ul>
		</div>
	</div>)

	return current ? vnode : null
}
