function Table(tbl)
  -- Проверяем, есть ли в атрибутах таблицы параметр widths
  if tbl.attr and tbl.attr.attributes then
    local widthsStr = nil
    -- В Pandoc 2.x/3.x атрибуты хранятся в виде списка пар ключ-значение
    for k, v in pairs(tbl.attr.attributes) do
      if k == "widths" then
        widthsStr = v
        break
      end
    end

    if widthsStr then
      -- Разделяем строку "15,20,65" по запятой
      local widths = {}
      for w in string.gmatch(widthsStr, "([^,]+)") do
        table.insert(widths, tonumber(w) / 100) -- Превращаем 15 в 0.15
      end

      -- Если количество указанных ширин совпадает с количеством колонок
      if #widths == #tbl.colspecs then
        for i, spec in ipairs(tbl.colspecs) do
          -- Принудительно ставим выравнивание (например, Left) и нужную ширину
          tbl.colspecs[i] = {spec[1], widths[i]}
        end
      else
        io.stderr:write("Внимание: количество ширин (" .. #widths .. ") не совпадает с количеством колонок (" .. #tbl.colspecs .. ")\n")
      end
    end
  end
  return tbl
end