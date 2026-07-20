using System;
using System.IO;
using System.Net;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Diagnostics;

// ---------- ---------- ---------- ---------- ----------
// D4SHandlers
// ---------- ---------- ---------- ---------- ----------
/**
 * D4S.AddRoute に渡すハンドラのプリセット
 */
public static class D4SHandlers
{
	// ---------- ---------- ----------
	// Hello
	// ---------- ---------- ----------
	/**
	 * ハンドラ実装例
	 */
	public static Func<HttpListenerContext, Task> Hello(D4S server)
	{
		return ctx => {
			return server.WriteTextAsync(ctx, "Hello World from .NET Framework D4S Handlers.");
		};
	}

	// ---------- ---------- ----------
	// CreateDirectoryTree
	// ---------- ---------- ----------
	/*
	 * ディレクトリ構造からJSONツリーを作成
	 *
	 * @param {string} path - ルートディレクトリへのパス
	 */
	public static Func<HttpListenerContext, Task> CreateDirectoryTree(D4S server)
	{
		return ctx =>
		{
			var param = D4S.GetParams(ctx);
			var path  = param.ContainsKey("path") ? param["path"] : "";

			if (!Path.IsPathRooted(path))
			{
				path = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, path);
			}

			if (!Directory.Exists(path))
			{
				return server.WriteTextAsync(ctx, "{}", "application/json", 403);
			}

			var dInfo = new DirectoryInfo(path);
			var obj   = new JsonDirectory(dInfo).ToObject();

			obj["path"] = dInfo.FullName; // 追加

			return server.WriteTextAsync(ctx, Json.Stringify(obj), "application/json");
		};
	}

	// ---------- ---------- ----------
	// CreateDirectoryTreeDiff
	// ---------- ---------- ----------
	/*
	 * 作成済みの JSONツリーを差分更新する
	 *
	 * @param {string} path - ルートディレクトリへのパス
	 * @param {JsonDirectoryData} json - 更新前のJSONツリーデータ
	 */
	public static Func<HttpListenerContext, Task> CreateDirectoryTreeDiff(D4S server)
	{
		return ctx =>
		{
			var param = D4S.GetParams(ctx);
			var path  = param.ContainsKey("path") ? param["path"] : "";
			var json  = param.ContainsKey("json") ? param["json"] : "";

			if (!Path.IsPathRooted(path))
			{
				path = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, path);
			}

			if (json == "" || !Directory.Exists(path))
			{
				return server.WriteTextAsync(ctx, "{}", "application/json", 403);
			}

			try
			{
				var obj = Json.Parse(json);

				JsonDirectory.Diff(obj, new DirectoryInfo(path));
				return server.WriteTextAsync(ctx, Json.Stringify(obj), "application/json");
			}
			catch (Exception err)
			{
				Console.WriteLine(err);
				return server.WriteTextAsync(ctx, "{}", "application/json", 400);
			}
		};
	}
}
