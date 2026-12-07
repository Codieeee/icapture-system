Option Explicit

Dim inputPath, outputPath, word, doc, pages
inputPath = WScript.Arguments(0)
outputPath = WScript.Arguments(1)

On Error Resume Next
Set word = CreateObject("Word.Application")
If Err.Number <> 0 Then
  WScript.Echo "CREATE_WORD_ERROR " & Err.Number & " " & Err.Description
  WScript.Quit 1
End If

word.Visible = False
word.DisplayAlerts = 0
word.Options.UpdateLinksAtOpen = False
Err.Clear
Set doc = word.Documents.Open(inputPath, False, True, False)
If Err.Number <> 0 Then
  WScript.Echo "OPEN_ERROR " & Err.Number & " " & Err.Description
  word.Quit 0
  WScript.Quit 2
End If

pages = doc.ComputeStatistics(2)
Err.Clear
doc.ExportAsFixedFormat outputPath, 17
If Err.Number <> 0 Then
  WScript.Echo "EXPORT_ERROR " & Err.Number & " " & Err.Description
  doc.Close 0
  word.Quit 0
  WScript.Quit 3
End If

doc.Close 0
word.Quit 0
WScript.Echo "PAGES " & pages
