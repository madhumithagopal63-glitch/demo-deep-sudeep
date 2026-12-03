############################################

# Existing Resource Group

############################################

data "azurerm_resource_group" "rg" {

  name = var.resource_group_name

}

############################################

# Virtual Network

############################################

resource "azurerm_virtual_network" "vnet" {

  name = "ITTech-vnet"

  location = data.azurerm_resource_group.rg.location

  resource_group_name = data.azurerm_resource_group.rg.name

  address_space = [

    "10.0.0.0/16"

  ]

}

############################################

# Subnet

############################################

resource "azurerm_subnet" "subnet" {

  name = "ITTech-subnet"

  resource_group_name = data.azurerm_resource_group.rg.name

  virtual_network_name = azurerm_virtual_network.vnet.name

  address_prefixes = [

    "10.0.1.0/24"

  ]

}

############################################

# Public IP

############################################

resource "azurerm_public_ip" "pip" {

  name = "ITTech-public-ip"

  location = data.azurerm_resource_group.rg.location

  resource_group_name = data.azurerm_resource_group.rg.name

  allocation_method = "Static"

  sku = "Standard"

  tags = var.tags

}

############################################

# Network Security Group

############################################

resource "azurerm_network_security_group" "nsg" {

  name = "ITTech-nsg"

  location = data.azurerm_resource_group.rg.location

  resource_group_name = data.azurerm_resource_group.rg.name

  tags = var.tags

  security_rule {

    name = "AllowSSH"

    priority = 110

    direction = "Inbound"

    access = "Allow"

    protocol = "Tcp"

    source_port_range = "*"

    destination_port_range = "22"

    source_address_prefix = "103.178.166.143/32"

    destination_address_prefix = "*"

  }

  security_rule {

    name = "AllowHTTP"

    priority = 100

    direction = "Inbound"

    access = "Allow"

    protocol = "Tcp"

    source_port_range = "*"

    destination_port_range = "80"

    source_address_prefix = "*"

    destination_address_prefix = "*"

  }

}

############################################

# Network Interface

############################################

resource "azurerm_network_interface" "nic" {

  name = "ITTech-nic"

  location = data.azurerm_resource_group.rg.location

  resource_group_name = data.azurerm_resource_group.rg.name

  ip_configuration {

    name = "internal"

    subnet_id = azurerm_subnet.subnet.id

    private_ip_address_allocation = "Dynamic"

    public_ip_address_id = azurerm_public_ip.pip.id

  }

}

############################################

# NSG Association

############################################

resource "azurerm_network_interface_security_group_association" "association" {

  network_interface_id = azurerm_network_interface.nic.id

  network_security_group_id = azurerm_network_security_group.nsg.id

}

############################################

# Linux Virtual Machine

############################################

resource "azurerm_linux_virtual_machine" "webvm" {

  name = var.vm_name

  location = data.azurerm_resource_group.rg.location

  resource_group_name = data.azurerm_resource_group.rg.name

  size = "Standard_B2s_v2"

  admin_username = var.admin_username

  tags = var.tags

  disable_password_authentication = true

  network_interface_ids = [

    azurerm_network_interface.nic.id

  ]

  admin_ssh_key {

    username = var.admin_username

    public_key = file(var.ssh_public_key_path)

  }

  os_disk {

    caching = "ReadWrite"

    storage_account_type = "StandardSSD_LRS"

  }

  source_image_reference {

    publisher = "Canonical"

    offer = "0001-com-ubuntu-server-jammy"

    sku = "22_04-lts-gen2"

    version = "latest"

  }

  custom_data = base64gzip(
    templatefile("${path.module}/cloud-init.yaml.tftpl", {
      admin_username = var.admin_username
      html_base64    = filebase64("${path.module}/website/index.html")
      css_base64     = filebase64("${path.module}/website/style.css")
      js_base64      = filebase64("${path.module}/website/script.js")
    })
  )


  depends_on = [

    azurerm_network_interface_security_group_association.association

  ]

}
 