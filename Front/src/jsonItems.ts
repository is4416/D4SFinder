// ---------- ---------- ---------- ---------- ----------
// exports
// ---------- ---------- ---------- ---------- ----------

import { extractBaseName } from "./utils"

export type {
	JsonItemData, JsonFileData, JsonDirectoryData
}

// ---------- ---------- ---------- ---------- ----------

export {
	JsonFile, JsonDirectory,
	utcToLocal, attributesToArray, attributesToString, sizeToString
}

// ---------- ---------- ---------- ---------- ----------
// implementation
// ---------- ---------- ---------- ---------- ----------

interface JsonItemData {
	attributes       : number
	creationTimeUtc  : string
	lastAccessTimeUtc: string
	lastWriteTimeUtc : string
}

// ---------- ---------- ---------- ---------- ----------

interface JsonFileData extends JsonItemData {
	size     : number
	extension: string
}

// ---------- ---------- ---------- ---------- ----------

interface JsonDirectoryData extends JsonItemData {
	path       ?: string
	files       : Record<string, JsonFileData>
	directories : Record<string, JsonDirectoryData>
}

// ---------- ---------- ---------- ---------- ----------

class JsonItem {
	#parent: JsonDirectory | null
	#name  : string
	#json  : JsonItemData
	#tag   : {
		nameLower: string
		pathLower: string
		[key: string]: any
	}

	constructor(parent: JsonDirectory | null, name: string , json: JsonItemData) {
		const nameLower = name.normalize().toLowerCase()

		this.#parent = parent
		this.#name   = name
		this.#json   = json
		this.#tag    = {
			nameLower: nameLower,
			pathLower: parent
				? parent.getFullPath(" ").normalize().toLowerCase() + " " + nameLower
				: nameLower
		}
	}

	get parent() { return this.#parent }
	get name() { return this.#name }
	get attributes() { return this.#json.attributes }
	get creationTimeUtc() { return this.#json.creationTimeUtc }
	get lastAccessTimeUtc() { return this.#json.lastAccessTimeUtc }
	get lastWriteTimeUtc() { return this.#json.lastWriteTimeUtc }
	get tag() { return this.#tag }
	get root(): JsonItem {
		let result: JsonItem = this
		while (result.parent) {
			result = result.parent
		}
		return result
	}

	set tag(
		value: {
			nameLower: string
			pathLower: string
			[key: string]: any
		}
	) { this.#tag = value }

	/**
	 * 親ディレクトリをルートから順に取得
	 */
	getParentDirectories(): JsonDirectory[] {
		const result: JsonDirectory[] = []

		let parent: JsonDirectory | null = this.parent
		while (parent) {
			result.push(parent)
			parent = parent.parent
		}

		return result.reverse()
	}

	/**
	 * フルパスを取得
	 */
	getFullPath(separator: string) {
		let result = this.getParentDirectories()
			.map(dir => dir.path
				? dir.path.endsWith(separator) ? dir.path.slice(0, -1) : dir.path
				: dir.name
			).join(separator)

		if (result) result += separator

		return result + (this instanceof JsonDirectory
			? this.path ?? this.name
			: this.name
		)
	}

	/**
	 * プロパティをJsonItemDataオブジェクトとして返す
	 */
	toObject(): JsonItemData {
		return {
			attributes       : this.attributes,
			creationTimeUtc  : this.creationTimeUtc,
			lastAccessTimeUtc: this.lastAccessTimeUtc,
			lastWriteTimeUtc : this.lastWriteTimeUtc
		}
	}

	/**
	 * jsonから再構築する, tagもリセット
	 */
	rebuild(json: JsonItemData): void {
		const nameLower = this.name.normalize().toLowerCase()

		this.#json = json
		this.#tag  = {
			nameLower: nameLower,
			pathLower: this.parent
				? this.parent.getFullPath(" ").normalize().toLowerCase() + " " + nameLower
				: nameLower
		}
	}
}

// ---------- ---------- ---------- ---------- ----------

class JsonFile extends JsonItem {
	#size     : number
	#extension: string

	constructor(parent: JsonDirectory, name: string, json: JsonFileData) {
		super(parent, name, json)

		this.#size      = json.size
		this.#extension = json.extension
	}

	get size() { return this.#size }
	get extension() { return this.#extension }

	/**
	 * プロパティをJsonFileDataオブジェクトとして返す
	 */
	override toObject(): JsonFileData {
		return {
			...super.toObject(),
			size     : this.size,
			extension: this.extension
		}
	}

	override rebuild(json: JsonFileData): void {
		super.rebuild(json)

		this.#size      = json.size
		this.#extension = json.extension
	}
}

// ---------- ---------- ---------- ---------- ----------

class JsonDirectory extends JsonItem {
	#path       : string | undefined
	#files      : JsonFile[]
	#directories: JsonDirectory[]

	constructor(parent: JsonDirectory | null, name: string, json: JsonDirectoryData) {
		super(parent, name, json)

		this.#path = json.path

		this.#files = Object.entries(json.files)
			.map(([key, val]) => new JsonFile(this, key, val))

		this.#directories = Object.entries(json.directories)
			.map(([key, val]) => new JsonDirectory(this, key, val))
	}

	get path() { return this.#path }
	get files(): readonly JsonFile[] { return this.#files }
	get directories(): readonly JsonDirectory[] { return this.#directories }

	/**
	 * プロパティをJsonDirectoryDataオブジェクトとして返す
	 */
	override toObject(): JsonDirectoryData {
		const files: Record<string, JsonFileData> = {}
		this.files.forEach(f => files[f.name] = f.toObject())

		const directories: Record<string, JsonDirectoryData> = {}
		this.directories.forEach(d => directories[d.name] = d.toObject())

		const result: JsonDirectoryData = {
			...super.toObject(),
			files,
			directories
		}
		if (this.path) result.path = this.path

		return result
	}

	override rebuild(json: JsonDirectoryData): void {
		this.#path = json.path

		super.rebuild(json)

		this.#files = Object.entries(json.files)
			.map(([key, val]) => new JsonFile(this, key, val))

		this.#directories = Object.entries(json.directories)
			.map(([key, val]) => new JsonDirectory(this, key, val))
	}

	/**
	 * 検索用のキャッシュを作成する
	 */
	createSearchCache(): Array<JsonFile | JsonDirectory>[] {
		const cache: Array<JsonFile | JsonDirectory>[] = []

		const add = (
			dir  : JsonDirectory,
			depth: number = 0
		) => {
			cache[depth] ??= []

			cache[depth].push(...dir.files)
			cache[depth].push(...dir.directories)

			dir.directories.forEach(d => add(d, depth + 1))
		}

		add(this)

		return cache
	}
}

// ---------- ---------- ---------- ---------- ----------
/**
 * UTC時刻の文字列をローカルタイムの文字列に変換
 */
const utcToLocal = (utc: string): string => {
	const pad = (n: number) => String(n).padStart(2, "0")
	const d   = new Date(utc)

	return `${ d.getFullYear() }/${ d.getMonth() + 1 }/${ d.getDate() } ${ pad(d.getHours()) }:${ pad(d.getMinutes()) }`
}

// ---------- ---------- ---------- ---------- ----------
/**
 * attributesから文字列に変換
 */
const attributesToArray = (attributes: number): string[] => {
	const result: string[] = []

	if (attributes & 1)     result.push("readOnly")
	if (attributes & 2)     result.push("hidden")
	if (attributes & 4)     result.push("system")
	if (attributes & 16)    result.push("directory")
	if (attributes & 32)    result.push("archive")

	return result
}

// ---------- ---------- ---------- ---------- ----------
/**
 * attributesから文字に変換
 */
const attributesToString = (attributes: number):string => {
	const result: string[] = []

	if (attributes & 1)     result.push("R")
	if (attributes & 2)     result.push("H")
	if (attributes & 4)     result.push("S")
	if (attributes & 16)    result.push("D")
	if (attributes & 32)    result.push("A")

	return result.join("")
}

// ---------- ---------- ---------- ---------- ----------
/**
 * バイトを文字列に成形
 */
const sizeToString = (byte: number) => {
	if (byte < 104) return `${ byte } B`

	const kb = byte / 1024
	if (kb < 100) return `${ kb.toFixed(1) } KB`

	const mb = kb / 1024
	if (mb < 100) return `${ mb.toFixed(1) } MB`

	const gb = mb / 1024
	return `${ gb.toFixed(1) } GB`
}
