// csc /win32icon:icon.ico D4SFinder.cs D4S.cs D4SHandlers.cs JsonItems.cs D4SShellHandlers.cs

using System.Net;
using System.Threading.Tasks;
using System.Diagnostics;

// ---------- ---------- ---------- ---------- ----------
// Program
// ---------- ---------- ---------- ---------- ----------

class Program
{
	// ---------- ---------- ----------
	// static Main
	// ---------- ---------- ----------

	static void Main()
	{
		string address  = "http://localhost:8000/";
		string rootPath = "./Front/dist"; // Document Root

		var server = new D4S(address, rootPath);

		server.AddRoute(HttpMethod.POST, "/api/createDirectoryTree", D4SHandlers.CreateDirectoryTree(server)); // path
		server.AddRoute(HttpMethod.POST, "/api/createDirectoryTreeDiff", D4SHandlers.CreateDirectoryTreeDiff(server)); // path, json
		server.AddRoute(HttpMethod.GET, "/api/getIcon", D4SShellHandlers.GetIcon(server)); // path, size = ["Small", "Normal", "Big", "Bigger", "Biggest"]

		Process.Start(address);
		server.Start().Wait();
	}
}
