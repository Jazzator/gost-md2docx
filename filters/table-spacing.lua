function Pandoc(doc)
  -- Проходим по всем блокам документа
  for i = 1, #doc.blocks - 1 do
    -- Если текущий блок — это таблица, а следующий — параграф
    if doc.blocks[i].t == "Table" and doc.blocks[i+1].t == "Para" then
      -- Оборачиваем следующий параграф в Div со стилем AfterTable
      -- Это заставит Pandoc применить к нему стиль из reference.docx
      local div = pandoc.Div(
        { doc.blocks[i+1] },
        pandoc.Attr("", {}, {["custom-style"] = "AfterTable"})
      )
      doc.blocks[i+1] = div
    end
  end
  return doc
end