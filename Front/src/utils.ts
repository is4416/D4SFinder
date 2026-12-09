// ---------- ---------- ---------- ---------- ----------
// exports
// ---------- ---------- ---------- ---------- ----------

export {
	extractBaseName,
	openFolderDialog,
	createDirectoryTree,
	saveToFile, downloadFile,
	explorer
}

// ---------- ---------- ---------- ---------- ----------
// implementation
// ---------- ---------- ---------- ---------- ----------

const extractBaseName = (path: string, separator: string): string => {
	const parts = path.split(separator).filter(Boolean)
	return parts[parts.length -1] ?? ""
}

// ---------- ---------- ---------- ---------- ----------

const openFolderDialog = (description: string, selectedFolder: string): Promise<string> => {
	const data = new FormData()

	data.append("app", "./app/OpenFolderDialog.exe")
	data.append("args", JSON.stringify([description, selectedFolder]))

	return fetch("/api/executeProcess", {
		method: "POST",
		body  : data
	}).then(data => {
		if (!data.ok) throw new Error("error: openFolderDialog")
		return data.text()
	})
}

// ---------- ---------- ---------- ---------- ----------

const createDirectoryTree = (rootPath: string) => {
	const data = new FormData()

	data.append("path", rootPath)

	return fetch("/api/createDirectoryTree", {
		method: "POST",
		body  : data
	}).then(data => {
		if (!data.ok) throw new Error("error: createDirectoryTree: " + rootPath)
		return data.json()
	})
}

// ---------- ---------- ---------- ---------- ----------

const saveToFile = (text: string, saveFilePath: string): Promise<void> => {
	const data = new FormData()

	data.append("data", text)
	data.append("path", saveFilePath)

	return fetch("/api/saveToFile", {
		method: "POST",
		body  : data
	}).then(data => {
		if (!data.ok) throw new Error("error: saveToFile")
	})
}

// ---------- ---------- ---------- ---------- ----------

const downloadFile = (filePath: string): void => {
	const input = document.createElement("input") as HTMLInputElement
	input.type  = "hidden"
	input.name  = "path"
	input.value = filePath

	const form = document.createElement("form") as HTMLFormElement
	form.style.display = "none"
	form.method        = "post"
	form.action        = "/api/loadFromFile"
	form.appendChild(input)

	document.body.appendChild(form)
	form.submit()
	form.remove()
}

// ---------- ---------- ---------- ---------- ----------

const explorer = (path: string, select: boolean = false): Promise<void> => {
	const data = new FormData()

	const args = select
		? JSON.stringify(["/e,", `/select,"${ path }"`])
		: JSON.stringify([path])

	data.append("app", "explorer")
	data.append("args", args)

	return fetch("./api/executeProcess", {
		method: "POST",
		body  : data
	}).then(data => {
		if (!data.ok) throw new Error("error: explorer")
	})
}