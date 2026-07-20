using System;
using System.Net;
using System.Threading.Tasks;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;

// ---------- ---------- ---------- ---------- ----------
// D4SShellHandlers
// ---------- ---------- ---------- ---------- ----------

public static class D4SShellHandlers
{
	// ---------- ---------- ----------
	// GetIcon
	// ---------- ---------- ----------
	/**
	 * ファイルのアイコンを取得
	 */
	public static Func<HttpListenerContext, Task> GetIcon(D4S server)
	{
		return async ctx => {
			var param = D4S.GetParams(ctx);
			var path  = param.ContainsKey("path") ? param["path"] : "";
			var size  = param.ContainsKey("size") ? param["size"] : "";

			var iconSize = IconSize.Normal;
			switch (size.ToLower())
			{
				case "small"  : iconSize = IconSize.Small;   break;
				case "big"    : iconSize = IconSize.Big;     break;
				case "bigger" : iconSize = IconSize.Bigger;  break;
				case "biggest": iconSize = IconSize.Biggest; break;
			}

			using (Bitmap bitmap = D4SShell.GetIcon(path, iconSize))
			using (MemoryStream stream = new MemoryStream())
			{
				if (bitmap == null)
				{
					await server.WriteTextAsync(ctx, "icon not found", statusCode: 404);
					return;
				}

				bitmap.Save(stream, ImageFormat.Png);
				stream.Position = 0;

				await server.WriteStreamAsync(ctx, stream, "image/png");
			}
		};
	}
}
